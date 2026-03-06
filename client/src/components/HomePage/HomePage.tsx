import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { notification, Table, Tag, Button, Card, Input, Switch } from "antd";
import { CalendarOutlined, CheckCircleOutlined, DisconnectOutlined, PlusOutlined } from "@ant-design/icons";
import axios from "axios";
import ListeningButton from "../ListeningButton/ListeningButton";
import { MeetingSummary } from "../../types";
import { BACKEND_URL } from "../../constants";
import "./HomePage.css";

/**
 * Extract LinkedIn username from various input formats.
 * Accepts: "bob", "linkedin.com/in/bob", "www.linkedin.com/in/bob",
 *          "https://www.linkedin.com/in/bob", "https://linkedin.com/in/bob/", etc.
 * Returns just the username slug (e.g. "bob").
 */
const parseLinkedInUsername = (input: string): string => {
  const trimmed = input.trim();
  if (!trimmed) return "";

  // If the input contains "/in/", extract everything after it
  const inIndex = trimmed.indexOf("/in/");
  if (inIndex !== -1) {
    // Grab everything after "/in/" and strip trailing slashes
    return trimmed.slice(inIndex + 4).replace(/\/+$/, "");
  }

  // Otherwise treat the whole input as a plain username
  return trimmed;
};

const HomePage = () => {
  const navigate = useNavigate();
  const [meetingUrl, setMeetingUrl] = useState("");
  const [linkedInInput, setLinkedInInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [meetings, setMeetings] = useState<MeetingSummary[]>([]);

  // Calendar connection state
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [calendarEmail, setCalendarEmail] = useState<string | null>(null);
  const [customKeywords, setCustomKeywords] = useState<string[]>([]);
  const [joinAll, setJoinAll] = useState(false);
  const [newKeyword, setNewKeyword] = useState("");

  // Fetch meetings + calendar status on mount
  useEffect(() => {
    fetchMeetings();
    fetchCalendarStatus();
  }, []);

  const fetchMeetings = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/meetings`);
      setMeetings(res.data);
    } catch {
      console.error("Failed to fetch meetings");
    }
  };

  const fetchCalendarStatus = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/calendar/status`);
      setCalendarConnected(res.data.connected);
      setCalendarEmail(res.data.platformEmail);
      setCustomKeywords(res.data.customKeywords || []);
      setJoinAll(res.data.joinAll || false);
    } catch {
      console.error("Failed to fetch calendar status");
    }
  };

  // Redirect recruiter to Google OAuth consent screen
  const connectCalendar = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/calendar/auth-url`);
      window.location.href = res.data.url;
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      notification.error({
        message: "Cannot connect calendar",
        description: err.response?.data?.error || "Google OAuth not configured on the server.",
      });
    }
  };

  // Disconnect calendar from Recall.ai
  const disconnectCalendar = async () => {
    try {
      await axios.delete(`${BACKEND_URL}/api/calendar`);
      setCalendarConnected(false);
      setCalendarEmail(null);
      notification.success({ message: "Calendar disconnected" });
    } catch {
      notification.error({ message: "Failed to disconnect calendar" });
    }
  };

  // Add a custom keyword to the filter list
  const addKeyword = async () => {
    const kw = newKeyword.trim().toLowerCase();
    if (!kw || customKeywords.includes(kw)) return;
    const updated = [...customKeywords, kw];
    try {
      await axios.put(`${BACKEND_URL}/api/calendar/settings`, { customKeywords: updated });
      setCustomKeywords(updated);
      setNewKeyword("");
    } catch {
      notification.error({ message: "Failed to save keyword" });
    }
  };

  // Remove a custom keyword
  const removeKeyword = async (kw: string) => {
    const updated = customKeywords.filter((k) => k !== kw);
    try {
      await axios.put(`${BACKEND_URL}/api/calendar/settings`, { customKeywords: updated });
      setCustomKeywords(updated);
    } catch {
      notification.error({ message: "Failed to remove keyword" });
    }
  };

  // Toggle "join all meetings" mode
  const toggleJoinAll = async (checked: boolean) => {
    try {
      await axios.put(`${BACKEND_URL}/api/calendar/settings`, { joinAll: checked });
      setJoinAll(checked);
    } catch {
      notification.error({ message: "Failed to update setting" });
    }
  };

  const sendBot = async () => {
    // Basic URL validation
    try {
      new URL(meetingUrl);
    } catch {
      notification.error({
        message: "Invalid URL",
        description: "Please enter a valid meeting URL.",
      });
      return;
    }

    // Parse the LinkedIn input to extract a clean username
    const username = parseLinkedInUsername(linkedInInput);
    const candidateLinkedIn = username
      ? `https://www.linkedin.com/in/${username}`
      : null;

    try {
      setLoading(true);
      const res = await axios.post(`${BACKEND_URL}/api/invite_bot`, {
        meetingUrl,
        candidateName: username || "Unknown Candidate",
        candidateLinkedIn,
      });

      notification.success({
        message: "Notetaker sent!",
        description: `Contrario Notetaker is joining the meeting for ${username || "the candidate"}.`,
      });

      // Navigate to the new meeting detail page
      navigate(`/meetings/${res.data.meeting.id}`);
    } catch (error: unknown) {
      setLoading(false);
      const err = error as { response?: { data?: { message?: string } } };
      notification.error({
        message: "Failed to send bot",
        description: err.response?.data?.message
          ? JSON.stringify(err.response.data.message)
          : "Unknown error",
      });
    }
  };

  // Status tag colors
  const statusColor = (status: string) => {
    switch (status) {
      case "done": return "green";
      case "pending": return "blue";
      case "processing": return "orange";
      case "failed": return "red";
      default: return "default";
    }
  };

  // Rating display as stars
  const renderRating = (rating: number | null) => {
    if (!rating) return "-";
    return "★".repeat(Math.round(rating)) + "☆".repeat(5 - Math.round(rating));
  };

  // Ant Design table columns
  const columns = [
    {
      title: "Candidate",
      dataIndex: "candidateName",
      key: "candidateName",
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status: string) => <Tag color={statusColor(status)}>{status}</Tag>,
    },
    {
      title: "Rating",
      dataIndex: "rating",
      key: "rating",
      render: (rating: number | null) => (
        <span style={{ color: "#faad14" }}>{renderRating(rating)}</span>
      ),
    },
    {
      title: "Date",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (date: string) =>
        new Date(date).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
    },
  ];

  return (
    <div className="HomePage">
      {/* Bot dispatcher section */}
      <div className="HomePage--dispatcher">
        <input
          className="HomePage--input"
          type="text"
          placeholder="Paste meeting URL (Zoom, Meet, Teams...)"
          value={meetingUrl}
          onChange={(e) => setMeetingUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && sendBot()}
        />
        <input
          className="HomePage--input HomePage--input--name"
          type="text"
          placeholder="LinkedIn username or URL (e.g. bob)"
          value={linkedInInput}
          onChange={(e) => setLinkedInInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && sendBot()}
        />
        {loading ? (
          <ListeningButton />
        ) : (
          <button
            className={`HomePage--button ${meetingUrl ? "HomePage--button--active" : ""}`}
            onClick={sendBot}
          >
            Start Notetaker
          </button>
        )}
      </div>

      {/* Calendar auto-join section */}
      <Card className="HomePage--calendar" size="small">
        <div className="HomePage--calendar-row">
          <CalendarOutlined style={{ fontSize: 20, color: "#0d6efd" }} />
          {calendarConnected ? (
            <div style={{ flex: 1 }}>
              <div className="HomePage--calendar-row">
                <div className="HomePage--calendar-info">
                  <span className="HomePage--calendar-status">
                    <CheckCircleOutlined style={{ color: "#52c41a" }} /> Calendar connected
                  </span>
                  {calendarEmail && (
                    <span className="HomePage--calendar-email">{calendarEmail}</span>
                  )}
                </div>
                <Button
                  size="small"
                  icon={<DisconnectOutlined />}
                  onClick={disconnectCalendar}
                  danger
                >
                  Disconnect
                </Button>
              </div>

              {/* Join all toggle */}
              <div className="HomePage--calendar-setting">
                <Switch size="small" checked={joinAll} onChange={toggleJoinAll} />
                <span>Join ALL meetings with a video link (no keyword filter)</span>
              </div>

              {/* Keyword filter -- only shown when joinAll is off */}
              {!joinAll && (
                <div className="HomePage--calendar-keywords">
                  <span className="HomePage--calendar-kw-label">Auto-join when title contains:</span>
                  <div className="HomePage--calendar-kw-tags">
                    {["interview", "screening", "candidate", "call with", "technical screen", "phone screen", "hiring", "recruiter", "intro chat", "introduction"].map((kw) => (
                      <Tag key={kw} color="blue">{kw}</Tag>
                    ))}
                    {customKeywords.map((kw) => (
                      <Tag key={kw} color="green" closable onClose={() => removeKeyword(kw)}>
                        {kw}
                      </Tag>
                    ))}
                  </div>
                  <div className="HomePage--calendar-kw-add">
                    <Input
                      size="small"
                      placeholder="Add keyword (e.g. intro chat, sandeep x)"
                      value={newKeyword}
                      onChange={(e) => setNewKeyword(e.target.value)}
                      onPressEnter={addKeyword}
                      style={{ width: 250 }}
                    />
                    <Button size="small" icon={<PlusOutlined />} onClick={addKeyword}>
                      Add
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="HomePage--calendar-info">
                <span className="HomePage--calendar-status">Auto-join interviews</span>
                <span className="HomePage--calendar-hint">
                  Connect your Google Calendar and Contrario Notetaker joins interview meetings automatically
                </span>
              </div>
              <Button type="primary" onClick={connectCalendar}>
                Connect Google Calendar
              </Button>
            </>
          )}
        </div>
      </Card>

      {/* Open roles (mock data) */}
      <div className="HomePage--jobs">
        <h2 className="HomePage--meetings-title">Open Roles</h2>
        <div className="HomePage--jobs-grid">
          {[
            { id: "1", title: "Backend Engineer - Python" },
            { id: "2", title: "Fullstack Engineer - React/Node" },
            { id: "3", title: "Data Engineer - SQL/ETL" },
            { id: "4", title: "DevOps Engineer - AWS/K8s" },
            { id: "5", title: "ML Engineer - Python/PyTorch" },
            { id: "6", title: "Frontend Engineer - React/TypeScript" },
            { id: "7", title: "iOS Engineer - Swift" },
            { id: "8", title: "Product Manager - Technical" },
          ].map((job) => (
            <Tag key={job.id} color="blue" className="HomePage--job-tag">
              {job.title}
            </Tag>
          ))}
        </div>
        <p className="HomePage--jobs-hint">
          Candidates are matched to these roles after interviews. Mock data.
        </p>
      </div>

      {/* Past meetings table */}
      <div className="HomePage--meetings">
        <h2 className="HomePage--meetings-title">Past Interviews</h2>
        <Table
          dataSource={meetings}
          columns={columns}
          rowKey="id"
          onRow={(record) => ({
            onClick: () => navigate(`/meetings/${record.id}`),
            style: { cursor: "pointer" },
          })}
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: "No interviews yet. Send a bot to get started." }}
        />
      </div>
    </div>
  );
};

export default HomePage;
