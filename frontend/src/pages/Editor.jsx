import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import "../editor.css";

function authHeaders() {
  const token = localStorage.getItem("token");
  return { Authorization: `Bearer ${token}` };
}

function Editor() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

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
        await api(`/documents/${id}`, {
          method: "PUT",
          headers: authHeaders(),
          body: JSON.stringify({ title, content }),
        });
        lastSaved.current = { title, content };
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

  return (
    <div className="ed">
      <nav className="ed-navbar">
        <div className="ed-navbar-inner">
          <div className="ed-left">
            <Link to="/dashboard" className="ed-pill">Back</Link>
            <Link to="/dashboard" className="ed-logo">SyncPad</Link>
            <input
              type="text"
              className="ed-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Untitled"
              maxLength={120}
              aria-label="Document title"
              disabled={loading || !!error}
            />
          </div>

          <div className="ed-right">
            {/* Presence, connection and save status go here later */}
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