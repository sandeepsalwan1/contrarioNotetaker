const express = require("express");
const axios = require("axios");
const config = require("../config");
const { analyzeMeeting } = require("../utils");
const { findByBotId, updateMeeting } = require("../store");
const { sendEvent } = require("../events");

const router = express.Router();

/**
 * Recall.ai bot status change webhook.
 * When bot status is "done", we fetch the transcript + video URL,
 * run OpenAI analysis, and push results to the frontend via SSE.
 */
router.post("/status_change", async (req, res) => {
  console.log("Received webhook:", JSON.stringify(req.body, null, 2));

  const body = req.body || {};
  const data = body.data || {};

  // Respond immediately so Recall doesn't retry
  res.status(200).send("OK");

  // Recall webhook payload: { event: "bot.done", data: { bot: { id }, data: { code } } }
  const statusCode = data.data?.code;
  const botId = data.bot?.id || data.bot_id;

  if (statusCode !== "done") {
    console.log(`Ignoring webhook with status: ${statusCode}`);
    return;
  }

  // Find the meeting record by bot ID
  const meeting = findByBotId(botId);
  if (!meeting) {
    console.error(`No meeting found for bot ${botId}`);
    return;
  }

  try {
    // Update status to processing
    updateMeeting(meeting.id, { status: "processing" });

    const headers = {
      Authorization: `Token ${config.recallApiKey}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    };

    // Fetch bot details -- transcript + video URL are both in media_shortcuts
    // The old /bot/{id}/transcript endpoint is deprecated.
    const botResponse = await axios.get(
      `https://${config.recallRegion}.recall.ai/api/v1/bot/${botId}`,
      { headers }
    );

    const bot = botResponse.data;
    const recording = bot?.recordings?.[0];
    const shortcuts = recording?.media_shortcuts || {};

    // Extract video download URL
    const videoUrl = shortcuts.video_mixed?.data?.download_url || null;

    // Transcript shortcut contains a download_url to a JSON file, not inline data.
    // We need to download the actual transcript content from that URL.
    const transcriptDownloadUrl = shortcuts.transcript?.data?.download_url;
    if (!transcriptDownloadUrl) {
      console.error("No transcript download URL found");
      updateMeeting(meeting.id, { status: "failed" });
      sendEvent({ error: "No transcript available", meetingId: meeting.id });
      return;
    }

    console.log("Downloading transcript from:", transcriptDownloadUrl.slice(0, 100) + "...");
    const transcriptResponse = await axios.get(transcriptDownloadUrl);
    let transcript = transcriptResponse.data;

    // The downloaded JSON can be an array of utterances or an object with results
    if (transcript && !Array.isArray(transcript)) {
      transcript = transcript.results || [transcript];
    }

    console.log(`Transcript entries: ${transcript?.length || 0}`);

    if (!transcript || transcript.length === 0) {
      updateMeeting(meeting.id, { status: "failed" });
      sendEvent({ error: "No transcript found", meetingId: meeting.id });
      return;
    }

    // Format transcript as readable text for OpenAI
    const transcriptText = transcript
      .map((entry) => {
        const speaker = entry.speaker || "Unknown";
        const words = entry.words?.map((w) => w.text).join(" ") || entry.text || "";
        return `${speaker}: ${words}`;
      })
      .join("\n");

    console.log("Transcript text preview:", transcriptText.slice(0, 300));

    // Run OpenAI structured analysis
    const analysis = await analyzeMeeting(transcriptText, meeting.candidateName);

    // Persist all results
    updateMeeting(meeting.id, {
      status: "done",
      transcript,
      analysis,
      videoUrl,
    });

    // Push results to connected frontend via SSE
    sendEvent({
      meetingId: meeting.id,
      analysis,
      transcript,
      videoUrl,
    });
  } catch (error) {
    console.error("Error processing meeting:", error);
    updateMeeting(meeting.id, { status: "failed" });
    sendEvent({ error: "Error processing meeting", meetingId: meeting.id });
  }
});

module.exports = router;
