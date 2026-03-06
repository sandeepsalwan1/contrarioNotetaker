const dotenv = require("dotenv");

dotenv.config();

// Core API keys -- required for the app to start
const requiredEnvVars = ["RECALL_API_KEY", "RECALL_REGION", "OPENAI_API_KEY"];

const validateEnvVars = (vars) => {
  const missingVars = vars.filter((v) => !process.env[v]);
  if (missingVars.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingVars.join(", ")}`
    );
  }
};

validateEnvVars(requiredEnvVars);

module.exports = {
  recallApiKey: process.env.RECALL_API_KEY,
  recallRegion: process.env.RECALL_REGION,
  openaiApiKey: process.env.OPENAI_API_KEY,

  // Google Calendar OAuth -- optional, needed for Phase 2 calendar auto-join
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI || "http://localhost:3000/api/calendar/callback",
};
