const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Simple JSON file-based meeting storage.
// Fine for POC/demo. Swap to SQLite or Postgres for production.
const DATA_FILE = path.join(__dirname, "meetings.json");

/**
 * Load all meetings from disk.
 * Returns an array of meeting objects.
 */
const loadMeetings = () => {
  try {
    if (!fs.existsSync(DATA_FILE)) return [];
    const raw = fs.readFileSync(DATA_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
};

/**
 * Save the full meetings array to disk.
 */
const saveMeetings = (meetings) => {
  fs.writeFileSync(DATA_FILE, JSON.stringify(meetings, null, 2), "utf-8");
};

/**
 * Create a new meeting record and persist it.
 * Returns the created meeting object.
 */
const createMeeting = ({ botId, meetingUrl, candidateName, candidateLinkedIn }) => {
  const meetings = loadMeetings();
  const meeting = {
    id: crypto.randomUUID(),
    botId,
    meetingUrl,
    candidateName: candidateName || "Unknown Candidate",
    candidateLinkedIn: candidateLinkedIn || null,
    status: "pending",
    transcript: null,
    analysis: null,
    videoUrl: null,
    createdAt: new Date().toISOString(),
  };
  meetings.push(meeting);
  saveMeetings(meetings);
  return meeting;
};

/**
 * Update a meeting by its id. Only overwrites provided fields.
 * Returns the updated meeting, or null if not found.
 */
const updateMeeting = (id, updates) => {
  const meetings = loadMeetings();
  const idx = meetings.findIndex((m) => m.id === id);
  if (idx === -1) return null;
  meetings[idx] = { ...meetings[idx], ...updates };
  saveMeetings(meetings);
  return meetings[idx];
};

/**
 * Find a meeting by its Recall bot ID.
 * Returns the meeting object or null.
 */
const findByBotId = (botId) => {
  const meetings = loadMeetings();
  return meetings.find((m) => m.botId === botId) || null;
};

/**
 * Get a single meeting by its id.
 */
const getMeeting = (id) => {
  const meetings = loadMeetings();
  return meetings.find((m) => m.id === id) || null;
};

/**
 * Get all meetings, sorted newest first.
 */
const getAllMeetings = () => {
  const meetings = loadMeetings();
  return meetings.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

module.exports = {
  createMeeting,
  updateMeeting,
  findByBotId,
  getMeeting,
  getAllMeetings,
};
