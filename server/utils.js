const config = require("./config");
const OpenAI = require("openai");

const openai = new OpenAI({
  apiKey: config.openaiApiKey,
});

// Mock job list for role matching. Replace with real Contrario API later.
const MOCK_JOBS = [
  { job_id: "1", title: "Backend Engineer - Python" },
  { job_id: "2", title: "Fullstack Engineer - React/Node" },
  { job_id: "3", title: "Data Engineer - SQL/ETL" },
  { job_id: "4", title: "DevOps Engineer - AWS/K8s" },
  { job_id: "5", title: "ML Engineer - Python/PyTorch" },
  { job_id: "6", title: "Frontend Engineer - React/TypeScript" },
  { job_id: "7", title: "iOS Engineer - Swift" },
  { job_id: "8", title: "Product Manager - Technical" },
];

// JSON schema for OpenAI structured output.
// Defines exactly what fields we expect back from the model.
const MEETING_ANALYSIS_SCHEMA = {
  name: "meeting_analysis",
  strict: true,
  schema: {
    type: "object",
    properties: {
      meeting_notes: {
        type: "array",
        items: { type: "string" },
        description: "Bullet-point summary of key discussion points from the interview",
      },
      candidate_evaluation: {
        type: "string",
        description: "Assessment of candidate's skills, experience, and communication style",
      },
      candidate_rating: {
        type: "number",
        description: "Overall candidate rating from 1 to 5 (1=poor, 5=excellent)",
      },
      skills: {
        type: "array",
        description: "Each skill mentioned or demonstrated, with a confidence score 0.0-1.0",
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: "Skill name, e.g. python, typescript, communication" },
            score: { type: "number", description: "Confidence score from 0.0 to 1.0" },
          },
          required: ["name", "score"],
          additionalProperties: false,
        },
      },
      concerns: {
        type: "array",
        items: { type: "string" },
        description: "Red flags or concerns about the candidate, if any",
      },
      suggested_roles: {
        type: "array",
        items: {
          type: "object",
          properties: {
            job_id: { type: "string" },
            job_title: { type: "string" },
            reason: { type: "string" },
          },
          required: ["job_id", "job_title", "reason"],
          additionalProperties: false,
        },
        description: "Roles from the provided job list that match this candidate",
      },
    },
    required: [
      "meeting_notes",
      "candidate_evaluation",
      "candidate_rating",
      "skills",
      "concerns",
      "suggested_roles",
    ],
    additionalProperties: false,
  },
};

/**
 * Analyze a meeting transcript using OpenAI structured output.
 * Returns structured JSON with notes, evaluation, skills, rating, concerns, and role suggestions.
 *
 * @param {string} transcriptText - The full meeting transcript as a string
 * @param {string} candidateName - Name of the candidate being interviewed
 * @returns {object} Structured analysis result matching MEETING_ANALYSIS_SCHEMA
 */
const analyzeMeeting = async (transcriptText, candidateName) => {
  const jobListStr = MOCK_JOBS.map(
    (j) => `- ID: ${j.job_id}, Title: ${j.title}`
  ).join("\n");

  const response = await openai.chat.completions.create({
    model: "gpt-5",
    response_format: {
      type: "json_schema",
      json_schema: MEETING_ANALYSIS_SCHEMA,
    },
    messages: [
      {
        role: "system",
        content: `You are a recruiter assistant for Contrario. Given an interview transcript between a recruiter and a candidate named "${candidateName}", produce a structured analysis.

Your output must include:
1. meeting_notes: Bullet-point summary of what was discussed.
2. candidate_evaluation: Assessment of the candidate's skills, experience, and communication.
3. candidate_rating: Rating from 1 to 5 (1=poor, 5=excellent).
4. skills: An array of objects, each with a "name" (string) and "score" (0.0 to 1.0). Include all technical and soft skills mentioned or demonstrated.
5. concerns: Any red flags or concerns. Empty array if none.
6. suggested_roles: Which roles from the job list below best match this candidate, with reasons.

Available roles:
${jobListStr}`,
      },
      {
        role: "user",
        content: `Interview transcript:\n\n${transcriptText}`,
      },
    ],
  });

  const data = JSON.parse(response.choices[0].message.content);
  return data;
};

module.exports = { analyzeMeeting, MOCK_JOBS };
