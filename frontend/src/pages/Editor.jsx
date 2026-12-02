import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import api from "../services/api";
import "../editor.css";

function authHeaders() {
  const token = localStorage.getItem("token");
  return { Authorization: `Bearer ${token}` };
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function Editor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = getUser();

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);

  const lastSaved = useRef(null);

  useEffect(() => {

    let active = true;

    async function load() {
      try {
        const data = await api(`/documents/${id}`, { headers: authHeaders() });
        if (!active) return;
        console.log(data);
        const doc = data.document || data;
        setTitle(doc.title || "");
        setContent(doc.content || "");
        setUpdatedAt(doc.updatedAt || null);
        lastSaved.current = { title: doc.title || "", content: doc.content || "" };
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          navigate("/login");
          return;
        }
        setError(
          err.status === 404
            ? "This document could not be found."
            : "Could not load this document."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Temporary autosave. Remove when Socket.IO handles saving.
  useEffect(() => {
    if (!lastSaved.current) return;
    if (
      lastSaved.current.title === title &&
      lastSaved.current.content === content
    ) {
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const updated = await api(`/documents/${id}`, {
          method: "PUT",
          headers: authHeaders(),
          body: JSON.stringify({ title, content }),
        });
        lastSaved.current = { title, content };
        if (updated?.updatedAt) setUpdatedAt(updated.updatedAt);
      } catch {
        // Retries on the next change
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [title, content, id]);

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy the link.");
    }
  }

  function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  }

  return (
    <div className="ed">
      <div
        className={`ed-backdrop${sidebarOpen ? " open" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`ed-sidebar${sidebarOpen ? " open" : ""}`} aria-hidden={!sidebarOpen}>
        <div className="ed-sidebar-header">
          <div className="ed-sidebar-avatar">
            {(user?.username?.[0] || "U").toUpperCase()}
          </div>
          <div className="ed-sidebar-user">
            <strong>{user?.username || "Account"}</strong>
            <span>{user?.email || ""}</span>
          </div>
          <button
            type="button"
            className="ed-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 12L6 8l4-4" />
            </svg>
          </button>
        </div>

        <nav className="ed-sidebar-nav">
          <button
            type="button"
            className="ed-sidebar-item"
            onClick={() => navigate("/dashboard")}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M16 13H8M16 17H8M10 9H8" />
            </svg>
            <span>My documents</span>
          </button>

          <button
            type="button"
            className={`ed-sidebar-item${showProfile ? " selected" : ""}`}
            onClick={() => setShowProfile((prev) => !prev)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M20 21a8 8 0 1 0-16 0" />
            </svg>
            <span>Profile</span>
          </button>

          {showProfile && (
            <div className="ed-profile-card">
              <div>
                <small>Username</small>
                <p>{user?.username || "N/A"}</p>
              </div>
              <div>
                <small>Email</small>
                <p>{user?.email || "N/A"}</p>
              </div>
            </div>
          )}
        </nav>

        <div className="ed-sidebar-footer">
          <button type="button" className="ed-sidebar-item ed-sidebar-logout" onClick={logout}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <nav className="ed-navbar">
        <div className="ed-navbar-inner">
          <div className="ed-left">
            <button
              type="button"
              className="ed-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <rect x="3" y="4.5" width="18" height="3.2" rx="1.6" />
                <rect x="3" y="10.4" width="18" height="3.2" rx="1.6" />
                <rect x="3" y="16.3" width="18" height="3.2" rx="1.6" />
              </svg>
            </button>
            <Link to="/dashboard" className="ed-logo">SyncPad</Link>
          </div>

          <div className="ed-center">
            {editingTitle ? (
              <input
                type="text"
                className="ed-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => setEditingTitle(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "Escape") setEditingTitle(false);
                }}
                placeholder="Untitled"
                maxLength={120}
                aria-label="Document title"
                autoFocus
                disabled={loading || !!error}
              />
            ) : (
              <span
                className="ed-title-text"
                onClick={() => !loading && !error && setEditingTitle(true)}
              >
                {title || "Untitled"}
              </span>
            )}
            <button
              type="button"
              className="ed-title-btn"
              onClick={() => setEditingTitle((prev) => !prev)}
              disabled={loading || !!error}
              aria-label="Rename document"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>
          </div>

          <div className="ed-right">
            {updatedAt && (
              <span className="ed-updated">Updated {formatDate(updatedAt)}</span>
            )}
            <button type="button" className="ed-pill" onClick={share}>
              {copied ? "Link copied" : "Share"}
            </button>
          </div>
        </div>
      </nav>

      <main className="ed-main">
        {error ? (
          <div className="ed-message">
            <p>{error}</p>
            <Link to="/dashboard" className="ed-pill">Back to dashboard</Link>
          </div>
        ) : (
          <div className="ed-page">
            <textarea
              className="ed-textarea"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={loading ? "Loading" : "Start writing"}
              disabled={loading}
              spellCheck
              aria-label="Document content"
            />
          </div>
        )}
      </main>
    </div>
  );
}

export default Editor;