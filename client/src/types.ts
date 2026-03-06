// Shared types for Contrario Notetaker frontend

/** A single skill with name and confidence score */
export interface Skill {
  name: string;
  score: number;
}

/** A suggested role from the AI analysis */
export interface SuggestedRole {
  job_id: string;
  job_title: string;
  reason: string;
}

/** Structured AI analysis output */
export interface MeetingAnalysis {
  meeting_notes: string[];
  candidate_evaluation: string;
  candidate_rating: number;
  skills: Skill[];
  concerns: string[];
  suggested_roles: SuggestedRole[];
}

/** A single transcript entry from Recall.ai */
export interface TranscriptEntry {
  speaker: string;
  words: { text: string; start_time: number; end_time: number }[];
}

/** Meeting summary for the list view (lightweight, no transcript/analysis) */
export interface MeetingSummary {
  id: string;
  candidateName: string;
  candidateLinkedIn: string | null;
  status: string;
  rating: number | null;
  createdAt: string;
}

/** Full meeting record for the detail view */
export interface Meeting {
  id: string;
  botId: string;
  meetingUrl: string;
  candidateName: string;
  candidateLinkedIn: string | null;
  status: string;
  transcript: TranscriptEntry[] | null;
  analysis: MeetingAnalysis | null;
  videoUrl: string | null;
  createdAt: string;
}
