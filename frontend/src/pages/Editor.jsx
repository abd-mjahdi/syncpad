import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useEditor, EditorContent } from "@tiptap/react";
import { Mark } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

const TextStyleMark = Mark.create({
  name: "textStyle",
  parseHTML() {
    return [{ tag: "span" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (el) => el.style.color || null,
        renderHTML: (attrs) => (attrs.color ? { style: `color: ${attrs.color}` } : {}),
      },
      fontSize: {
        default: null,
        parseHTML: (el) => el.style.fontSize || null,
        renderHTML: (attrs) => (attrs.fontSize ? { style: `font-size: ${attrs.fontSize}` } : {}),
      },
    };
  },
});
import socket from "../socket/socket";
import api from "../services/api";
import { downloadDocumentExport } from "../services/exportService";
import { importDocumentDocx } from "../services/importService";
import "../editor.css";

function authHeaders(sharingToken) {
  const token = localStorage.getItem("token");
  const headers = { Authorization: `Bearer ${token}` };
  if (sharingToken) headers["x-sharing-token"] = sharingToken;
  return headers;
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

const EMPTY_TIPTAP_DOC = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

function normalizeEditorContent(content) {
  if (content == null || content === "") {
    return EMPTY_TIPTAP_DOC;
  }
  return content;
}

function contentEquals(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function Editor() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const sharingToken = searchParams.get("token");
  const navigate = useNavigate();
  const user = getUser();

  const [title, setTitle] = useState("");
  const [permission, setPermission] = useState(null);
  const [sharingEnabled, setSharingEnabled] = useState(false);
  const [shareLink, setShareLink] = useState("");
  const [shareLoading, setShareLoading] = useState(false);
  const [socketConnected, setSocketConnected] = useState(socket.connected);
  const [roomUsers, setRoomUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [filePanel, setFilePanel] = useState(null);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [exportError, setExportError] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [, setToolbarTick] = useState(0);

  const docIdRef = useRef(id);
  const editorRef = useRef(null);
  const pendingContentRef = useRef(null);
  const fileMenuRef = useRef(null);
  const importInputRef = useRef(null);

  const editor = useEditor({
    extensions: [StarterKit, TextStyleMark],
    content: EMPTY_TIPTAP_DOC,
    editable: false,
    onTransaction: () => {
      setToolbarTick((t) => t + 1);
    },
    onUpdate: ({ editor: ed }) => {
      socket.emit("update-document", {
        documentId: docIdRef.current,
        content: ed.getJSON(),
      });
    },
  });

  function setTextStyle(attrs) {
    if (!editor) return;
    const next = { ...editor.getAttributes("textStyle"), ...attrs };
    if (!next.color && !next.fontSize) {
      editor.chain().focus().unsetMark("textStyle").run();
    } else {
      editor.chain().focus().setMark("textStyle", next).run();
    }
  }

  function applyEditorContent(nextContent) {
    const content = normalizeEditorContent(nextContent);
    if (editorRef.current) {
      editorRef.current.commands.setContent(content, { emitUpdate: false });
      pendingContentRef.current = null;
    } else {
      pendingContentRef.current = content;
    }
  }

  useEffect(() => {
    editorRef.current = editor;
    if (editor && pendingContentRef.current !== null) {
      editor.commands.setContent(pendingContentRef.current, { emitUpdate: false });
      pendingContentRef.current = null;
    }
  }, [editor]);

  useEffect(() => {
    if (editor) {
      editor.setEditable(!loading && !error);
    }
  }, [editor, loading, error]);

  useEffect(() => {
    docIdRef.current = id;
    let active = true;

    async function load() {
      try {
        const data = await api(`/documents/${id}`, { headers: authHeaders(sharingToken) });
        if (!active) return;
        const doc = data.document || data;
        setTitle(doc.title || "");
        applyEditorContent(doc.content);
        setSharingEnabled(Boolean(doc.sharing?.enabled));
        setPermission(doc.owner === user?.id ? "owner" : sharingToken ? "editor" : null);
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          socket.disconnect();
          navigate("/login", {
            state: { from: `/documents/${id}${sharingToken ? `?token=${sharingToken}` : ""}` },
          });
          return;
        }
        setError(
          err.status === 404
            ? "This document could not be found."
            : err.status === 403
              ? "You do not have access to this document."
              : "Could not load this document."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    function joinRoom() {
      setSocketConnected(true);
      socket.emit("join-document", { documentId: id, sharingToken });
    }

    function onDisconnect() {
      setSocketConnected(false);
      setRoomUsers([]);
    }

    function onDocumentJoined(payload) {
      if (!active || payload.documentId !== id) return;
      setPermission(payload.permission);
      setSharingEnabled(Boolean(payload.sharingEnabled));
      setTitle(payload.title || "");
      applyEditorContent(payload.content);
    }

    function onRoomUsers(users) {
      if (!active) return;
      setRoomUsers(Array.isArray(users) ? users : []);
    }

    function onDocumentUpdated(payload) {
      if (!active || payload.documentId !== id) return;
      if (payload.title !== undefined) setTitle(payload.title);
      if (
        payload.content !== undefined &&
        !contentEquals(editorRef.current?.getJSON(), payload.content)
      ) {
        applyEditorContent(payload.content);
      }
    }

    function onUpdateError(err) {
      if (!active) return;
      setError(err?.message || "Could not update document.");
    }

    function onJoinError(err) {
      if (!active) return;
      setError(err?.message || "Could not join document.");
    }

    function onConnectError() {
      if (!active) return;
      setSocketConnected(false);
    }

    socket.on("connect", joinRoom);
    socket.on("disconnect", onDisconnect);
    socket.on("document-joined", onDocumentJoined);
    socket.on("room-users", onRoomUsers);
    socket.on("document-updated", onDocumentUpdated);
    socket.on("document-update-error", onUpdateError);
    socket.on("document-join-error", onJoinError);
    socket.on("connect_error", onConnectError);

    if (socket.connected) {
      joinRoom();
    } else {
      socket.connect();
    }

    load();
    return () => {
      active = false;
      socket.off("connect", joinRoom);
      socket.off("disconnect", onDisconnect);
      socket.off("document-joined", onDocumentJoined);
      socket.off("room-users", onRoomUsers);
      socket.off("document-updated", onDocumentUpdated);
      socket.off("document-update-error", onUpdateError);
      socket.off("document-join-error", onJoinError);
      socket.off("connect_error", onConnectError);
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, sharingToken]);

  async function enableSharing() {
    if (shareLoading) return;
    setShareLoading(true);
    try {
      const data = await api(`/documents/${id}/share`, {
        method: "POST",
        headers: authHeaders(sharingToken),
      });
      setSharingEnabled(true);
      setShareLink(data.shareLink || "");
      setCopied(false);
    } catch (err) {
      setError(err.message || "Could not enable sharing.");
    } finally {
      setShareLoading(false);
    }
  }

  async function disableSharing() {
    if (shareLoading) return;
    setShareLoading(true);
    try {
      await api(`/documents/${id}/share`, {
        method: "DELETE",
        headers: authHeaders(sharingToken),
      });
      setSharingEnabled(false);
      setShareLink("");
      setCopied(false);
    } catch (err) {
      setError(err.message || "Could not disable sharing.");
    } finally {
      setShareLoading(false);
    }
  }

  async function copyShareLink() {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy the link.");
    }
  }

  useEffect(() => {
    if (!fileMenuOpen) return;

    function onPointerDown(event) {
      if (!fileMenuRef.current?.contains(event.target)) {
        closeFileMenu();
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [fileMenuOpen]);

  async function handleImportFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || importing || loading || error) return;

    const currentText = editorRef.current?.getText?.().trim() || "";
    if (
      currentText &&
      !window.confirm("Import will replace the current document content. Continue?")
    ) {
      return;
    }

    setImportError("");
    setExportError("");
    setImporting(true);
    try {
      const imported = await importDocumentDocx({
        documentId: id,
        file,
        sharingToken,
      });
      const nextContent = imported.content || EMPTY_TIPTAP_DOC;
      applyEditorContent(nextContent);

      const untitled =
        !title ||
        title === "Untitled" ||
        title === "Untitled document";
      const nextTitle =
        untitled && imported.suggestedTitle ? imported.suggestedTitle : title;

      if (nextTitle !== title) setTitle(nextTitle);

      socket.emit("update-document", {
        documentId: id,
        content: nextContent,
        ...(nextTitle !== title ? { title: nextTitle } : {}),
      });
      closeFileMenu();
    } catch (err) {
      setImportError(err.message || "Could not import this Word file.");
    } finally {
      setImporting(false);
    }
  }

  async function handleExport(format) {
    if (exportingFormat || importing || loading || error) return;

    const snapshot = {
      title: title || "Untitled",
      content: structuredClone(editorRef.current?.getJSON() ?? EMPTY_TIPTAP_DOC),
    };

    setExportError("");
    setExportingFormat(format);
    try {
      await downloadDocumentExport({
        documentId: id,
        format,
        sharingToken,
        ...snapshot,
      });
      closeFileMenu();
    } catch (err) {
      setExportError(err.message || "Could not export this document.");
    } finally {
      setExportingFormat(null);
    }
  }

  function closeFileMenu() {
    setFileMenuOpen(false);
    setFilePanel(null);
    setExportError("");
    setImportError("");
  }

  function startRename() {
    closeFileMenu();
    setEditingTitle(true);
  }

  function handleTitleChange(e) {
    const nextTitle = e.target.value;
    setTitle(nextTitle);
    socket.emit("update-document", { documentId: id, title: nextTitle });
  }

  function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    socket.disconnect();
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

      <header className="ed-header">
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
                onChange={handleTitleChange}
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
          </div>

          <div className="ed-right">
            {sharingEnabled && roomUsers.length > 1 && (
              <div className="ed-presence" aria-label="Connected users">
                {roomUsers.map((u) => (
                  <div key={u.userId} className="ed-presence-user" title={u.username}>
                    <div className="ed-presence-avatar">
                      {(u.username?.[0] || "U").toUpperCase()}
                    </div>
                    <span className="ed-presence-name">{u.username}</span>
                  </div>
                ))}
              </div>
            )}
            {!socketConnected && (
              <span className="ed-status">
                <i className="ed-status-dot" />
                Offline
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="ed-main">
        {error ? (
          <div className="ed-message">
            <p>{error}</p>
            <Link to="/dashboard" className="ed-pill">Back to dashboard</Link>
          </div>
        ) : (
          <div className="editor-container">
            <div className="toolbar">
              <div className="ed-file" ref={fileMenuRef}>
                <button
                  type="button"
                  className={`ed-file-btn${fileMenuOpen ? " open" : ""}`}
                  onClick={() => {
                    if (fileMenuOpen) closeFileMenu();
                    else setFileMenuOpen(true);
                  }}
                  disabled={loading || !!error}
                  aria-haspopup="menu"
                  aria-expanded={fileMenuOpen}
                >
                  File
                </button>
                {fileMenuOpen && (
                  <div className="ed-file-menu" role="menu">
                    <button
                      type="button"
                      className="ed-file-item"
                      role="menuitem"
                      onClick={startRename}
                    >
                      Rename
                    </button>

                    {permission === "owner" && (
                      <div className={`ed-file-submenu-wrap${filePanel === "share" ? " open" : ""}`}>
                        <button
                          type="button"
                          className="ed-file-item"
                          role="menuitem"
                          aria-haspopup="menu"
                          aria-expanded={filePanel === "share"}
                          onClick={() =>
                            setFilePanel((prev) => (prev === "share" ? null : "share"))
                          }
                        >
                          <span>Share</span>
                          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M6 4l4 4-4 4" />
                          </svg>
                        </button>
                        {filePanel === "share" && (
                          <div className="ed-file-panel" role="menu">
                            <div className="ed-share-row">
                              <span>Sharing {sharingEnabled ? "on" : "off"}</span>
                              <button
                                type="button"
                                className="ed-share-toggle"
                                onClick={sharingEnabled ? disableSharing : enableSharing}
                                disabled={shareLoading}
                              >
                                {shareLoading
                                  ? "..."
                                  : sharingEnabled
                                    ? "Turn off"
                                    : "Turn on"}
                              </button>
                            </div>
                            {sharingEnabled && (
                              shareLink ? (
                                <div className="ed-share-link-row">
                                  <input
                                    type="text"
                                    className="ed-share-input"
                                    value={shareLink}
                                    readOnly
                                    aria-label="Share link"
                                  />
                                  <button
                                    type="button"
                                    className="ed-share-copy"
                                    onClick={copyShareLink}
                                  >
                                    {copied ? "Copied" : "Copy"}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="ed-share-new"
                                  onClick={enableSharing}
                                  disabled={shareLoading}
                                >
                                  Generate new link
                                </button>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      className="ed-file-item"
                      role="menuitem"
                      onClick={() => importInputRef.current?.click()}
                      disabled={importing || !!exportingFormat}
                    >
                      {importing ? "Importing Word…" : "Import Word (.docx)"}
                    </button>
                    {importError && (
                      <p className="ed-file-error">{importError}</p>
                    )}

                    <div className={`ed-file-submenu-wrap${filePanel === "export" ? " open" : ""}`}>
                      <button
                        type="button"
                        className="ed-file-item"
                        role="menuitem"
                        aria-haspopup="menu"
                        aria-expanded={filePanel === "export"}
                        onClick={() =>
                          setFilePanel((prev) => (prev === "export" ? null : "export"))
                        }
                      >
                        <span>Export as</span>
                        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M6 4l4 4-4 4" />
                        </svg>
                      </button>
                      {filePanel === "export" && (
                        <div className="ed-file-submenu" role="menu">
                          <button
                            type="button"
                            className="ed-file-item"
                            role="menuitem"
                            onClick={() => handleExport("pdf")}
                            disabled={!!exportingFormat}
                          >
                            {exportingFormat === "pdf" ? "Exporting PDF…" : "PDF"}
                          </button>
                          <button
                            type="button"
                            className="ed-file-item"
                            role="menuitem"
                            onClick={() => handleExport("docx")}
                            disabled={!!exportingFormat}
                          >
                            {exportingFormat === "docx" ? "Exporting Word…" : "Word (.docx)"}
                          </button>
                        </div>
                      )}
                    </div>
                    {exportError && (
                      <p className="ed-file-error">{exportError}</p>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => editor?.chain().focus().undo().run()}
                disabled={!editor || loading || !editor.can().undo()}
                aria-label="Undo"
                title="Undo"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7v6h6" />
                  <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => editor?.chain().focus().redo().run()}
                disabled={!editor || loading || !editor.can().redo()}
                aria-label="Redo"
                title="Redo"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 7v6h-6" />
                  <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7" />
                </svg>
              </button>

              <span className="toolbar-sep" />

              <select
                className="toolbar-select"
                value={editor?.getAttributes("textStyle").fontSize || "16px"}
                onChange={(e) => setTextStyle({ fontSize: e.target.value })}
                disabled={!editor || loading}
                aria-label="Font size"
                title="Font size"
              >
                <option value="12px">12</option>
                <option value="14px">14</option>
                <option value="16px">16</option>
                <option value="18px">18</option>
                <option value="20px">20</option>
                <option value="24px">24</option>
                <option value="32px">32</option>
              </select>

              <input
                type="color"
                className="toolbar-color"
                value={editor?.getAttributes("textStyle").color || "#171717"}
                onChange={(e) => setTextStyle({ color: e.target.value })}
                disabled={!editor || loading}
                aria-label="Text color"
                title="Text color"
              />

              <span className="toolbar-sep" />

              <button
                type="button"
                className={editor?.isActive("bold") ? "active" : ""}
                onClick={() => editor?.chain().focus().toggleBold().run()}
                disabled={!editor || loading}
                aria-label="Bold"
                title="Bold"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
                  <path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
                </svg>
              </button>

              <button
                type="button"
                className={editor?.isActive("italic") ? "active" : ""}
                onClick={() => editor?.chain().focus().toggleItalic().run()}
                disabled={!editor || loading}
                aria-label="Italic"
                title="Italic"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="19" y1="4" x2="10" y2="4" />
                  <line x1="14" y1="20" x2="5" y2="20" />
                  <line x1="15" y1="4" x2="9" y2="20" />
                </svg>
              </button>

              <button
                type="button"
                className={editor?.isActive("underline") ? "active" : ""}
                onClick={() => editor?.chain().focus().toggleUnderline().run()}
                disabled={!editor || loading}
                aria-label="Underline"
                title="Underline"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 4v6a6 6 0 0 0 12 0V4" />
                  <line x1="4" y1="20" x2="20" y2="20" />
                </svg>
              </button>

              <button
                type="button"
                className={editor?.isActive("heading", { level: 1 }) ? "active" : ""}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
                disabled={!editor || loading}
                aria-label="Heading 1"
                title="Heading 1"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 12h8" />
                  <path d="M4 18V6" />
                  <path d="M12 18V6" />
                  <path d="M17 10l2-2v10" />
                </svg>
              </button>

              <button
                type="button"
                className={editor?.isActive("heading", { level: 2 }) ? "active" : ""}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
                disabled={!editor || loading}
                aria-label="Heading 2"
                title="Heading 2"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 12h8" />
                  <path d="M4 18V6" />
                  <path d="M12 18V6" />
                  <path d="M21 18h-4c0-4 4-3 4-6 0-1.5-2-2.5-4-1" />
                </svg>
              </button>

              <button
                type="button"
                className={editor?.isActive("bulletList") ? "active" : ""}
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
                disabled={!editor || loading}
                aria-label="Bullet list"
                title="Bullet list"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="8" y1="6" x2="21" y2="6" />
                  <line x1="8" y1="12" x2="21" y2="12" />
                  <line x1="8" y1="18" x2="21" y2="18" />
                  <circle cx="4" cy="6" r="1" fill="currentColor" />
                  <circle cx="4" cy="12" r="1" fill="currentColor" />
                  <circle cx="4" cy="18" r="1" fill="currentColor" />
                </svg>
              </button>

              <button
                type="button"
                className={editor?.isActive("orderedList") ? "active" : ""}
                onClick={() => editor?.chain().focus().toggleOrderedList().run()}
                disabled={!editor || loading}
                aria-label="Numbered list"
                title="Numbered list"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="10" y1="6" x2="21" y2="6" />
                  <line x1="10" y1="12" x2="21" y2="12" />
                  <line x1="10" y1="18" x2="21" y2="18" />
                  <path d="M4 6h1v4" />
                  <path d="M4 10h2" />
                  <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
                </svg>
              </button>
            </div>

            <input
              ref={importInputRef}
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              hidden
              onChange={handleImportFile}
            />
            <EditorContent editor={editor} className="ed-content" />
          </div>
        )}
      </main>
    </div>
  );
}

export default Editor;