const express = require("express");
const axios = require("axios");
const config = require("../config");
const { eventsHandler } = require("../events");
const { createMeeting, getAllMeetings, getMeeting, updateMeeting } = require("../store");

const router = express.Router();

// SSE endpoint for real-time updates to the frontend
router.get("/events", eventsHandler);

/**
 * POST /api/invite_bot
 * Send a Contrario Notetaker to a meeting.
 * Accepts meetingUrl and optional candidateName.
 */
router.post("/invite_bot", async (req, res) => {
  const { meetingUrl, candidateName, candidateLinkedIn } = req.body;
  try {
    const response = await axios.post(
      `https://${config.recallRegion}.recall.ai/api/v1/bot`,
      {
        bot_name: "MeetingBot",
        meeting_url: meetingUrl,
        recording_config: {
          transcript: {
            provider: {
              recallai_streaming: {
                mode: "prioritize_accuracy",
              },
            },
          },
        },
      },
      {
        headers: {
          Authorization: `Token ${config.recallApiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
      }
    );

    // Create a local meeting record linked to the Recall bot
    const meeting = createMeeting({
      botId: response.data.id,
      meetingUrl,
      candidateName: candidateName || "Unknown Candidate",
      candidateLinkedIn: candidateLinkedIn || null,
    });

    res.json({ meeting, bot: response.data });
  } catch (error) {
    console.error("Failed to invite bot", error);
    const status = error.response?.status || 500;
    const message = error.response?.data || "Internal error";
    res.status(400).json({ status, message });
  }
});

/**
 * GET /api/meetings
 * List all meetings, newest first.
 */
router.get("/meetings", (req, res) => {
  const meetings = getAllMeetings();
  // Return lightweight list (without full transcript/analysis for perf)
  const list = meetings.map((m) => ({
    id: m.id,
    candidateName: m.candidateName,
    candidateLinkedIn: m.candidateLinkedIn,
    status: m.status,
    rating: m.analysis?.candidate_rating || null,
    createdAt: m.createdAt,
  }));
  res.json(list);
});

/**
 * GET /api/meetings/:id
 * Get full meeting details including transcript, analysis, and video URL.
 */
router.get("/meetings/:id", (req, res) => {
  const meeting = getMeeting(req.params.id);
  if (!meeting) {
    return res.status(404).json({ error: "Meeting not found" });
  }
  res.json(meeting);
});

/**
 * PATCH /api/meetings/:id
 * Update meeting metadata (e.g. LinkedIn URL label).
 */
router.patch("/meetings/:id", (req, res) => {
  const { candidateLinkedIn } = req.body;
  const updated = updateMeeting(req.params.id, { candidateLinkedIn });
  if (!updated) {
    return res.status(404).json({ error: "Meeting not found" });
  }
  res.json(updated);
});

/**
 * GET /api/meetings/:id/video-url
 * Fetch a fresh video URL from Recall.ai (signed URLs expire after 5 hours).
 */
router.get("/meetings/:id/video-url", async (req, res) => {
  const meeting = getMeeting(req.params.id);
  if (!meeting) {
    return res.status(404).json({ error: "Meeting not found" });
  }
  if (!meeting.botId) {
    return res.status(400).json({ error: "No bot associated with this meeting" });
  }

  try {
    const response = await axios.get(
      `https://${config.recallRegion}.recall.ai/api/v1/bot/${meeting.botId}`,
      {
        headers: {
          Authorization: `Token ${config.recallApiKey}`,
          Accept: "application/json",
        },
      }
    );

    const videoUrl =
      response.data?.recordings?.[0]?.media_shortcuts?.video_mixed?.data
        ?.download_url || null;

    // Update the stored URL as well
    if (videoUrl) {
      updateMeeting(meeting.id, { videoUrl });
    }

    res.json({ videoUrl });
  } catch (error) {
    console.error("Failed to fetch video URL", error);
    res.status(500).json({ error: "Failed to fetch video URL" });
  }
});

module.exports = router;
