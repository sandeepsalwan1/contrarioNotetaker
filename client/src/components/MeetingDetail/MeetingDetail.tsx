import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Tabs, Tag, Progress, Input, Button, notification, Spin, Card } from "antd";
import {
  ArrowLeftOutlined,
  StarFilled,
  StarOutlined,
  LinkOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { Meeting } from "../../types";
import { BACKEND_URL } from "../../constants";
import "./MeetingDetail.css";

const MeetingDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [loading, setLoading] = useState(true);
  const [linkedIn, setLinkedIn] = useState("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  useEffect(() => {
    fetchMeeting();
    // Poll for updates while meeting is not done
    const interval = setInterval(() => {
      fetchMeeting();
    }, 5000);
    return () => clearInterval(interval);
  }, [id]);

  const fetchMeeting = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/meetings/${id}`);
      setMeeting(res.data);
      setLinkedIn(res.data.candidateLinkedIn || "");
      if (res.data.videoUrl) {
        setVideoUrl(res.data.videoUrl);
      }
      // Stop showing loader once we have data
      setLoading(false);
    } catch {
      setLoading(false);
      notification.error({ message: "Meeting not found" });
    }
  };

  // Fetch a fresh video URL (Recall signed URLs expire after 5hrs)
  const refreshVideoUrl = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/meetings/${id}/video-url`);
      if (res.data.videoUrl) {
        setVideoUrl(res.data.videoUrl);
      } else {
        notification.info({ message: "No video available yet" });
      }
    } catch {
      notification.error({ message: "Failed to fetch video URL" });
    }
  };

  // Save LinkedIn URL
  const saveLinkedIn = async () => {
    try {
      await axios.patch(`${BACKEND_URL}/api/meetings/${id}`, {
        candidateLinkedIn: linkedIn,
      });
      notification.success({ message: "LinkedIn saved" });
    } catch {
      notification.error({ message: "Failed to save LinkedIn" });
    }
  };

  if (loading) {
    return (
      <div className="MeetingDetail--loading">
        <Spin size="large" />
      </div>
    );
  }

  if (!meeting) {
    return <p>Meeting not found.</p>;
  }

  const { analysis, transcript, status, candidateName, createdAt } = meeting;
  const dateStr = new Date(createdAt).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  // Render star rating
  const renderStars = (rating: number) => {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
      stars.push(
        i <= Math.round(rating) ? (
          <StarFilled key={i} style={{ color: "#faad14", fontSize: 20 }} />
        ) : (
          <StarOutlined key={i} style={{ color: "#faad14", fontSize: 20 }} />
        )
      );
    }
    return stars;
  };

  // === Tab content builders ===

  const summaryTab = () => {
    if (!analysis) {
      return <p className="MeetingDetail--empty">Analysis not available yet.</p>;
    }
    return (
      <div className="MeetingDetail--summary">
        <div className="MeetingDetail--rating-row">
          <span className="MeetingDetail--label">Candidate Rating:</span>
          <span>{renderStars(analysis.candidate_rating)}</span>
          <span className="MeetingDetail--rating-num">
            {analysis.candidate_rating}/5
          </span>
        </div>

        <div className="MeetingDetail--section">
          <h3>Evaluation</h3>
          <p>{analysis.candidate_evaluation}</p>
        </div>

        <div className="MeetingDetail--section">
          <h3>Meeting Notes</h3>
          <ul>
            {analysis.meeting_notes.map((note, i) => (
              <li key={i}>{note}</li>
            ))}
          </ul>
        </div>

        {analysis.concerns.length > 0 && (
          <div className="MeetingDetail--section">
            <h3>Concerns</h3>
            <ul>
              {analysis.concerns.map((c, i) => (
                <li key={i} style={{ color: "#cf1322" }}>
                  {c}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  const transcriptTab = () => {
    if (!transcript || transcript.length === 0) {
      return <p className="MeetingDetail--empty">No transcript available.</p>;
    }
    return (
      <div className="MeetingDetail--transcript">
        {transcript.map((entry, i) => {
          const text = entry.words?.map((w) => w.text).join(" ") || "";
          const startTime = entry.words?.[0]?.start_time;
          const timeStr = startTime != null
            ? `[${Math.floor(startTime / 60)}:${String(Math.floor(startTime % 60)).padStart(2, "0")}]`
            : "";
          return (
            <div key={i} className="MeetingDetail--transcript-entry">
              <span className="MeetingDetail--speaker">
                {entry.speaker || "Unknown"} {timeStr}
              </span>
              <span className="MeetingDetail--words">{text}</span>
            </div>
          );
        })}
      </div>
    );
  };

  const skillsTab = () => {
    if (!analysis?.skills || !Array.isArray(analysis.skills) || analysis.skills.length === 0) {
      return <p className="MeetingDetail--empty">No skills data available.</p>;
    }

    // Sort skills by score descending
    const sorted = [...analysis.skills].sort((a, b) => b.score - a.score);

    // Build a {name: score} object for the raw JSON view
    const skillsMap: Record<string, number> = {};
    sorted.forEach((s) => { skillsMap[s.name] = s.score; });

    return (
      <div className="MeetingDetail--skills">
        <div className="MeetingDetail--skills-bars">
          {sorted.map((skill) => (
            <div key={skill.name} className="MeetingDetail--skill-row">
              <span className="MeetingDetail--skill-name">{skill.name}</span>
              <Progress
                percent={Math.round(skill.score * 100)}
                size="small"
                strokeColor={skill.score >= 0.7 ? "#52c41a" : skill.score >= 0.4 ? "#faad14" : "#ff4d4f"}
                style={{ flex: 1 }}
              />
            </div>
          ))}
        </div>

        <div className="MeetingDetail--section">
          <h3>Raw JSON</h3>
          <pre className="MeetingDetail--json">
            {JSON.stringify(skillsMap, null, 2)}
          </pre>
        </div>
      </div>
    );
  };

  const rolesTab = () => {
    if (!analysis?.suggested_roles || analysis.suggested_roles.length === 0) {
      return <p className="MeetingDetail--empty">No role suggestions available.</p>;
    }
    return (
      <div className="MeetingDetail--roles">
        {analysis.suggested_roles.map((role, i) => (
          <Card key={i} size="small" className="MeetingDetail--role-card">
            <h4>{role.job_title}</h4>
            <p>{role.reason}</p>
            <Tag color="blue">ID: {role.job_id}</Tag>
          </Card>
        ))}
      </div>
    );
  };

  // Build tabs array
  const tabs = [
    { key: "summary", label: "Summary", children: summaryTab() },
    { key: "transcript", label: "Transcript", children: transcriptTab() },
    { key: "skills", label: "Skills", children: skillsTab() },
    { key: "roles", label: "Recommended Roles", children: rolesTab() },
  ];

  return (
    <div className="MeetingDetail">
      {/* Back button */}
      <Button
        type="text"
        icon={<ArrowLeftOutlined />}
        onClick={() => navigate("/")}
        className="MeetingDetail--back"
      >
        Back
      </Button>

      {/* Meeting header */}
      <div className="MeetingDetail--header">
        <div>
          <p className="MeetingDetail--date">{dateStr}</p>
          <h1 className="MeetingDetail--title">
            Interview: {candidateName}
          </h1>
          <Tag color={status === "done" ? "green" : status === "failed" ? "red" : "blue"}>
            {status}
          </Tag>
        </div>
      </div>

      {/* Video player */}
      {(videoUrl || status === "done") && (
        <div className="MeetingDetail--video-section">
          {videoUrl ? (
            <video controls className="MeetingDetail--video">
              <source src={videoUrl} type="video/mp4" />
              Your browser does not support video playback.
            </video>
          ) : (
            <div className="MeetingDetail--video-placeholder">
              <p>Video not available</p>
            </div>
          )}
          <Button size="small" onClick={refreshVideoUrl}>
            Refresh video URL
          </Button>
        </div>
      )}

      {/* LinkedIn input */}
      <div className="MeetingDetail--linkedin">
        <LinkOutlined />
        <Input
          placeholder="Linkedin username: e.g. bob-smith"
          value={linkedIn}
          onChange={(e) => setLinkedIn(e.target.value)}
          style={{ maxWidth: 400 }}
        />
        <Button type="primary" size="small" onClick={saveLinkedIn}>
          Save
        </Button>
      </div>

      {/* Status message for in-progress meetings */}
      {status !== "done" && status !== "failed" && (
        <div className="MeetingDetail--processing">
          <Spin size="small" />
          <span>
            {status === "pending"
              ? "Notetaker is joining the meeting..."
              : "Processing transcript..."}
          </span>
        </div>
      )}

      {/* Tabs: Summary | Transcript | Skills | Roles */}
      <Tabs items={tabs} defaultActiveKey="summary" className="MeetingDetail--tabs" />
    </div>
  );
};

export default MeetingDetail;
