import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../services/api";
import "../dashboard.css";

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
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function Dashboard() {
  const navigate = useNavigate();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");

  const user = getUser();

  function clearSession() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  }

  function handleUnauthorized(err) {
    if (err?.status === 401) {
      clearSession();
      navigate("/login");
      return true;
    }
    return false;
  }

  useEffect(() => {

    let active = true;

    async function load() {
      try {
        const data = await api("/documents", { headers: authHeaders() });
        if (!active) return;
        const list = Array.isArray(data) ? data : data.documents || [];
        list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        setDocuments(list);
      } catch (err) {
        if (!active || handleUnauthorized(err)) return;
        setError("Could not load your documents. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createDocument() {
    if (creating) return;
    setCreating(true);
    setError("");

    try {
      const data = await api("/documents", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ title: "Untitled" }),
      });
      
      navigate(`/documents/${data._id}`);
    } catch (err) {
      if (handleUnauthorized(err)) return;
      setError("Could not create the document. Please try again.");
      setCreating(false);
    }
  }

  async function deleteDocument(e, id) {
    e.preventDefault();
    e.stopPropagation();

    if (!window.confirm("Are you sure you want to delete this document?")) return;

    try {
      await api(`/documents/${id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      setDocuments((prev) => prev.filter((doc) => doc._id !== id));
    } catch (err) {
      if (handleUnauthorized(err)) return;
      setError("Could not delete the document.");
    }
  }

  function startRename(e, doc) {
    e.preventDefault();
    e.stopPropagation();
    setEditingId(doc._id);
    setEditingTitle(doc.title || "Untitled");
  }

  async function saveRename(e, id) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    const trimmed = editingTitle.trim() || "Untitled";

    try {
      const updated = await api(`/documents/${id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ title: trimmed }),
      });

      setDocuments((prev) =>
        prev
          .map((doc) =>
            doc._id === id
              ? { ...doc, title: updated.title || trimmed, updatedAt: updated.updatedAt || doc.updatedAt }
              : doc
          )
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      );
    } catch (err) {
      if (handleUnauthorized(err)) return;
      setError("Could not rename the document.");
    } finally {
      setEditingId(null);
    }
  }

  function logout() {
    clearSession();
    navigate("/login");
  }

  return (
    <div className="dash">
      <nav className="dash-navbar">
        <div className="dash-navbar-inner">
          <Link to="/dashboard" className="dash-logo">SyncPad</Link>

          <div className="dash-user">
            <span className="dash-username">{user?.username || "Account"}</span>
            <button type="button" className="dash-pill" onClick={logout}>
              Log out
            </button>
          </div>
        </div>
      </nav>

      <main className="dash-main">
        <header className="dash-header dash-enter">
          <div>
            <h1>Your documents</h1>
            <p>Open a document or start a new one.</p>
          </div>

          <button
            type="button"
            className="dash-primary"
            onClick={createDocument}
            disabled={creating}
          >
            {creating ? "Creating" : "New document"}
          </button>
        </header>

        {error && <p className="dash-error">{error}</p>}

        {loading ? (
          <p className="dash-muted">Loading</p>
        ) : documents.length === 0 ? (
          <section className="dash-empty dash-enter" style={{ "--delay": "80ms" }}>
            <h2>No documents yet</h2>
            <p>Create your first document and share the link to start writing together.</p>
            <button
              type="button"
              className="dash-primary"
              onClick={createDocument}
              disabled={creating}
            >
              {creating ? "Creating" : "Create a document"}
            </button>
          </section>
        ) : (
          <section className="dash-grid">
            {documents.map((doc, i) => (
              <div
                key={doc._id}
                className="dash-card dash-enter"
                style={{ "--delay": `${Math.min(i, 8) * 50 + 80}ms`, cursor: "pointer" }}
                onClick={() => {
                  if (editingId !== doc._id) {
                    navigate(`/documents/${doc._id}`);
                  }
                }}
              >
                <div>
                  {editingId === doc._id ? (
                    <form
                      onSubmit={(e) => saveRename(e, doc._id)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        className="dash-rename-input"
                        autoFocus
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        onBlur={(e) => saveRename(e, doc._id)}
                        maxLength={120}
                      />
                    </form>
                  ) : (
                    <h3>{doc.title || "Untitled"}</h3>
                  )}
                </div>

                <div className="dash-card-footer">
                  <span>Updated {formatDate(doc.updatedAt)}</span>
                  <div className="dash-card-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="dash-card-action"
                      onClick={(e) => startRename(e, doc)}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      className="dash-card-action dash-card-delete"
                      onClick={(e) => deleteDocument(e, doc._id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}

export default Dashboard;