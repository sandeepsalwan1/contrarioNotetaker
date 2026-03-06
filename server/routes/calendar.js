const express = require("express");
const axios = require("axios");
const { google } = require("googleapis");
const config = require("../config");
const { createMeeting } = require("../store");

const router = express.Router();

// ==================== State ====================
// In production, store this per-user in a database.

let calendarState = {
  connected: false,
  calendarId: null,
  platformEmail: null,
  connectedAt: null,
};

// Default keywords that match common interview event titles
const DEFAULT_KEYWORDS = [
  "interview",
  "screening",
  "candidate",
  "call with",
  "technical screen",
  "phone screen",
  "hiring",
  "recruiter",
  "intro chat",
  "introduction",
];

// Recruiter's custom keywords + settings.
// customKeywords: extra words the recruiter adds (e.g. "sandeep x", "coffee chat")
// joinAll: if true, join EVERY meeting that has a video link (no keyword filtering)
let filterSettings = {
  customKeywords: [],
  joinAll: false,
};

// Combined list of all active keywords
const getActiveKeywords = () => {
  return [...DEFAULT_KEYWORDS, ...filterSettings.customKeywords];
};

// ==================== OAuth ====================

const getOAuth2Client = () => {
  return new google.auth.OAuth2(
    config.googleClientId,
    config.googleClientSecret,
    config.googleRedirectUri
  );
};

/**
 * GET /api/calendar/auth-url
 * Returns a Google OAuth URL for the recruiter to click.
 */
router.get("/auth-url", (req, res) => {
  if (!config.googleClientId || !config.googleClientSecret) {
    return res.status(400).json({
      error: "Google OAuth not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env",
    });
  }

  const oauth2Client = getOAuth2Client();
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: ["https://www.googleapis.com/auth/calendar.readonly"],
  });

  res.json({ url });
});

/**
 * GET /api/calendar/callback
 * Google redirects here after the recruiter approves access.
 * Exchanges auth code for refresh token, creates calendar in Recall.ai.
 */
router.get("/callback", async (req, res) => {
  const { code } = req.query;
  if (!code) {
    return res.status(400).send("Missing auth code");
  }

  try {
    const oauth2Client = getOAuth2Client();
    const { tokens } = await oauth2Client.getToken(code);
    const refreshToken = tokens.refresh_token;

    if (!refreshToken) {
      return res.status(400).send("No refresh token received. Try revoking access at https://myaccount.google.com/permissions and reconnecting.");
    }

    // Tell Recall.ai to start syncing this calendar
    const recallResponse = await axios.post(
      `https://${config.recallRegion}.recall.ai/api/v2/calendars/`,
      {
        platform: "google_calendar",
        oauth_client_id: config.googleClientId,
        oauth_client_secret: config.googleClientSecret,
        oauth_refresh_token: refreshToken,
      },
      {
        headers: {
          Authorization: `Token ${config.recallApiKey}`,
          "Content-Type": "application/json",
        },
      }
    );

    const calendar = recallResponse.data;

    calendarState = {
      connected: true,
      calendarId: calendar.id,
      platformEmail: calendar.platform_email || null,
      connectedAt: new Date().toISOString(),
    };

    console.log("Calendar connected:", calendar.id, calendar.platform_email);
    res.redirect("http://localhost:5173/?calendar=connected");
  } catch (error) {
    console.error("Calendar OAuth error:", error.response?.data || error.message);
    res.status(500).send("Failed to connect calendar: " + (error.response?.data?.detail || error.message));
  }
});

// ==================== Status & Settings ====================

/**
 * GET /api/calendar/status
 * Returns connection state + current filter settings.
 */
router.get("/status", (req, res) => {
  res.json({
    ...calendarState,
    defaultKeywords: DEFAULT_KEYWORDS,
    customKeywords: filterSettings.customKeywords,
    joinAll: filterSettings.joinAll,
  });
});

/**
 * PUT /api/calendar/settings
 * Update filter settings: custom keywords and joinAll toggle.
 * Body: { customKeywords?: string[], joinAll?: boolean }
 */
router.put("/settings", (req, res) => {
  const { customKeywords, joinAll } = req.body;

  if (customKeywords !== undefined) {
    // Accept comma-separated string or array
    if (typeof customKeywords === "string") {
      filterSettings.customKeywords = customKeywords
        .split(",")
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
    } else if (Array.isArray(customKeywords)) {
      filterSettings.customKeywords = customKeywords
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
    }
  }

  if (joinAll !== undefined) {
    filterSettings.joinAll = !!joinAll;
  }

  console.log("Filter settings updated:", filterSettings);

  res.json({
    customKeywords: filterSettings.customKeywords,
    joinAll: filterSettings.joinAll,
    allKeywords: getActiveKeywords(),
  });
});

/**
 * DELETE /api/calendar
 * Disconnect the calendar from Recall.ai.
 */
router.delete("/", async (req, res) => {
  if (!calendarState.connected || !calendarState.calendarId) {
    return res.status(400).json({ error: "No calendar connected" });
  }

  try {
    await axios.delete(
      `https://${config.recallRegion}.recall.ai/api/v2/calendars/${calendarState.calendarId}/`,
      {
        headers: { Authorization: `Token ${config.recallApiKey}` },
      }
    );

    calendarState = { connected: false, calendarId: null, platformEmail: null, connectedAt: null };
    res.json({ success: true });
  } catch (error) {
    console.error("Calendar disconnect error:", error.response?.data || error.message);
    res.status(500).json({ error: "Failed to disconnect calendar" });
  }
});

// ==================== Calendar Event Webhook ====================

/**
 * Check if a calendar event should get a notetaker.
 * If joinAll is on, any event with a meeting URL qualifies.
 * Otherwise, the title must contain at least one keyword.
 */
const shouldJoinEvent = (title) => {
  if (filterSettings.joinAll) return true;
  if (!title) return false;

  const lower = title.toLowerCase();
  return getActiveKeywords().some((kw) => lower.includes(kw));
};

/**
 * POST /webhook/calendar/webhook
 * Recall.ai sends this when a calendar event is created or updated.
 * We decide whether to auto-schedule a notetaker.
 */
router.post("/webhook", async (req, res) => {
  console.log("Calendar webhook:", JSON.stringify(req.body, null, 2));
  res.status(200).send("OK");

  const { data } = req.body || {};
  if (!data) return;

  const calendarEvent = data;
  const meetingUrl = calendarEvent.meeting_url;
  const eventId = calendarEvent.id;

  // Google Calendar: title is in raw.summary
  // Microsoft Outlook: title is in raw.subject
  const title = calendarEvent.raw?.summary || calendarEvent.raw?.subject || "";

  if (!meetingUrl) {
    console.log("Calendar event has no meeting URL, skipping");
    return;
  }

  if (!shouldJoinEvent(title)) {
    console.log(`Event "${title}" doesn't match filters, skipping`);
    return;
  }

  console.log(`Auto-joining: "${title}" - scheduling notetaker for ${meetingUrl}`);

  try {
    const response = await axios.post(
      `https://${config.recallRegion}.recall.ai/api/v2/calendar-events/${eventId}/bot/`,
      {
        bot_config: {
          bot_name: "Contrario Notetaker",
          recording_config: {
            transcript: {
              provider: {
                recallai_streaming: { mode: "prioritize_accuracy" },
              },
            },
          },
        },
      },
      {
        headers: {
          Authorization: `Token ${config.recallApiKey}`,
          "Content-Type": "application/json",
        },
      }
    );

    const bots = response.data?.bots || [];
    if (bots.length > 0) {
      const bot = bots[0];
      // Try to extract candidate name from event title
      const candidateName =
        title.replace(/interview|screening|call with|intro chat|introduction/gi, "").trim() ||
        "Calendar Interview";

      createMeeting({
        botId: bot.bot_id,
        meetingUrl,
        candidateName,
      });

      console.log(`Notetaker scheduled for "${title}", bot_id: ${bot.bot_id}`);
    }
  } catch (error) {
    console.error("Failed to schedule notetaker:", error.response?.data || error.message);
  }
});

module.exports = router;
