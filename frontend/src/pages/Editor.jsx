import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useEditor, EditorContent } from "@tiptap/react";
import { Mark } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import socket from "../socket/socket";
import api from "../services/api";
import { downloadDocumentExport } from "../services/exportService";
import { importDocumentDocx } from "../services/importService";
import "../editor.css";

const TextStyleMark = Mark.create({
  name: "textStyle",
  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (el) => {
          const style = el.style;
          if (!style.color && !style.fontSize && !style.fontFamily) return false;
          return {};
        },
      },
    ];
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
      fontFamily: {
        default: null,
        parseHTML: (el) => el.style.fontFamily || null,
        renderHTML: (attrs) =>
          attrs.fontFamily ? { style: `font-family: ${attrs.fontFamily}` } : {},
      },
    };
  },
});

const HighlightMark = Mark.create({
  name: "highlight",
  parseHTML() {
    return [
      { tag: "mark" },
      {
        style: "background-color",
        getAttrs: (value) => {
          if (!value || value === "transparent" || value === "inherit") return false;
          return { color: value };
        },
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ["mark", HTMLAttributes, 0];
  },
  addAttributes() {
    return {
      color: {
        default: "#fff3a0",
        parseHTML: (el) => el.style.backgroundColor || null,
        renderHTML: (attrs) => ({
          style: `background-color: ${attrs.color || "#fff3a0"}`,
        }),
      },
    };
  },
});

const OverlineMark = Mark.create({
  name: "overline",
  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (el) => {
          const line = `${el.style.textDecorationLine || ""} ${el.style.textDecoration || ""}`;
          return line.includes("overline") ? {} : false;
        },
      },
    ];
  },
  renderHTML() {
    return ["span", { style: "text-decoration: overline" }, 0];
  },
});

const FONTS = [
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Courier New", value: "'Courier New', Courier, monospace" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Trebuchet MS", value: "'Trebuchet MS', sans-serif" },
];

const FONT_SIZES = ["12px", "14px", "16px", "18px", "20px", "24px", "32px"];

const TEXT_COLORS = [
  { label: "Black", value: "#171717" },
  { label: "Red", value: "#b91c1c" },
  { label: "Blue", value: "#1d4ed8" },
  { label: "Green", value: "#166534" },
  { label: "Brown", value: "#a16207" },
  { label: "Purple", value: "#7e22ce" },
];

const HIGHLIGHTS = [
  { label: "None", value: "" },
  { label: "Yellow", value: "#fff3a0" },
  { label: "Green", value: "#bbf7d0" },
  { label: "Blue", value: "#bfdbfe" },
  { label: "Pink", value: "#fecaca" },
  { label: "Purple", value: "#e9d5ff" },
];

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
  const [editingTitle, setEditingTitle] = useState(false);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [filePanel, setFilePanel] = useState(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [exportError, setExportError] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [, setToolbarTick] = useState(0);

  const docIdRef = useRef(id);
  const editorRef = useRef(null);
  const pendingContentRef = useRef(null);
  const fileMenuRef = useRef(null);
  const shareMenuRef = useRef(null);
  const styleMenuRef = useRef(null);
  const importInputRef = useRef(null);

  const editor = useEditor({
    extensions: [StarterKit, TextStyleMark, HighlightMark, OverlineMark],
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
    if (!next.color) next.color = null;
    if (!next.fontSize) next.fontSize = null;
    if (!next.fontFamily) next.fontFamily = null;

    if (!next.color && !next.fontSize && !next.fontFamily) {
      editor.chain().focus().unsetMark("textStyle").run();
    } else {
      editor.chain().focus().setMark("textStyle", next).run();
    }
  }

  function applyHighlight(color) {
    if (!editor) return;
    if (!color) {
      editor.chain().focus().unsetMark("highlight").run();
      return;
    }
    editor.chain().focus().setMark("highlight", { color }).run();
  }

  function paragraphValue() {
    if (!editor) return "p";
    if (editor.isActive("heading", { level: 1 })) return "1";
    if (editor.isActive("heading", { level: 2 })) return "2";
    if (editor.isActive("heading", { level: 3 })) return "3";
    return "p";
  }

  function setParagraphStyle(value) {
    if (!editor) return;
    if (value === "p") editor.chain().focus().setParagraph().run();
    else editor.chain().focus().setHeading({ level: Number(value) }).run();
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
    if (!fileMenuOpen && !shareOpen && !styleMenuOpen) return;

    function onPointerDown(event) {
      if (fileMenuOpen && !fileMenuRef.current?.contains(event.target)) {
        closeFileMenu();
      }
      if (shareOpen && !shareMenuRef.current?.contains(event.target)) {
        setShareOpen(false);
      }
      if (styleMenuOpen && !styleMenuRef.current?.contains(event.target)) {
        setStyleMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [fileMenuOpen, shareOpen, styleMenuOpen]);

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

  const locked = !editor || loading;
  const fontFamily = editor?.getAttributes("textStyle")?.fontFamily || "";
  const fontSize = editor?.getAttributes("textStyle")?.fontSize || "16px";
  const sizeOptions = FONT_SIZES.includes(fontSize) ? FONT_SIZES : [fontSize, ...FONT_SIZES];
  const currentColor = (editor?.getAttributes("textStyle")?.color || "").toLowerCase();
  const currentHighlight = editor?.isActive("highlight")
    ? (editor.getAttributes("highlight").color || "").toLowerCase()
    : "";

  return (
    <div className="ed">
      <div
        className={`ed-backdrop${sidebarOpen ? " open" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`ed-sidebar${sidebarOpen ? " open" : ""}`} aria-hidden={!sidebarOpen}>
        <div className="ed-sidebar-header">
          <div className="ed-sidebar-user">
            <strong>{user?.username || "Account"}</strong>
            <span>{user?.email || ""}</span>
          </div>
          <button
            type="button"
            className="ed-sidebar-close"
            onClick={() => setSidebarOpen(false)}
          >
            Close
          </button>
        </div>

        <nav className="ed-sidebar-nav">
          <button
            type="button"
            className="ed-sidebar-item"
            onClick={() => navigate("/dashboard")}
          >
            Documents
          </button>
          <button
            type="button"
            className="ed-sidebar-item"
            onClick={() => navigate("/profile")}
          >
            Profile
          </button>
        </nav>

        <div className="ed-sidebar-footer">
          <button type="button" className="ed-sidebar-item" onClick={logout}>
            Log out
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
            >
              Menu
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
                  <span key={u.userId} className="ed-presence-name">
                    {u.username}
                  </span>
                ))}
              </div>
            )}
            {!socketConnected && <span className="ed-status">Offline</span>}
            {permission === "owner" && (
              <div className="ed-share" ref={shareMenuRef}>
                <button
                  type="button"
                  className={`ed-share-btn${shareOpen ? " open" : ""}`}
                  onClick={() => {
                    closeFileMenu();
                    setStyleMenuOpen(false);
                    setShareOpen((open) => !open);
                  }}
                  disabled={loading || !!error}
                >
                  Share
                </button>
                {shareOpen && (
                  <div className="ed-share-menu">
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
                    setShareOpen(false);
                    setStyleMenuOpen(false);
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
                        <span className="ed-file-caret" aria-hidden="true">›</span>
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
              <div className="toolbar-center">
              <div className="toolbar-group">
                <button
                  type="button"
                  className="tb-icon"
                  onClick={() => editor?.chain().focus().undo().run()}
                  disabled={locked || !editor.can().undo()}
                  aria-label="Undo"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 7v6h6" />
                    <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="tb-icon"
                  onClick={() => editor?.chain().focus().redo().run()}
                  disabled={locked || !editor.can().redo()}
                  aria-label="Redo"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 7v6h-6" />
                    <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7" />
                  </svg>
                </button>
              </div>

              <span className="toolbar-sep" />

              <div className="toolbar-group">
                <select
                  className="toolbar-select toolbar-font"
                  aria-label="Font"
                  value={fontFamily}
                  onChange={(e) => setTextStyle({ fontFamily: e.target.value })}
                  disabled={locked}
                >
                  <option value="">Default</option>
                  {FONTS.map((font) => (
                    <option key={font.label} value={font.value} style={{ fontFamily: font.value }}>
                      {font.label}
                    </option>
                  ))}
                  {fontFamily && !FONTS.some((font) => font.value === fontFamily) && (
                    <option value={fontFamily}>{fontFamily}</option>
                  )}
                </select>

                <select
                  className="toolbar-select toolbar-size"
                  aria-label="Font size"
                  value={fontSize}
                  onChange={(e) => setTextStyle({ fontSize: e.target.value })}
                  disabled={locked}
                >
                  {sizeOptions.map((size) => (
                    <option key={size} value={size}>
                      {parseInt(size, 10) || size}
                    </option>
                  ))}
                </select>

                <div className="ed-style" ref={styleMenuRef}>
                  <button
                    type="button"
                    className={`ed-style-btn${styleMenuOpen ? " open" : ""}`}
                    onClick={() => {
                      closeFileMenu();
                      setShareOpen(false);
                      setStyleMenuOpen((open) => !open);
                    }}
                    disabled={locked}
                    aria-haspopup="menu"
                    aria-expanded={styleMenuOpen}
                  >
                    Font style
                  </button>
                  {styleMenuOpen && (
                    <div className="ed-style-menu" role="menu">
                      <button
                        type="button"
                        className={`ed-file-item${paragraphValue() === "p" ? " active" : ""}`}
                        role="menuitem"
                        onClick={() => {
                          setParagraphStyle("p");
                          setStyleMenuOpen(false);
                        }}
                      >
                        Paragraph
                      </button>
                      <button
                        type="button"
                        className={`ed-file-item${paragraphValue() === "1" ? " active" : ""}`}
                        role="menuitem"
                        onClick={() => {
                          setParagraphStyle("1");
                          setStyleMenuOpen(false);
                        }}
                      >
                        Heading 1
                      </button>
                      <button
                        type="button"
                        className={`ed-file-item${paragraphValue() === "2" ? " active" : ""}`}
                        role="menuitem"
                        onClick={() => {
                          setParagraphStyle("2");
                          setStyleMenuOpen(false);
                        }}
                      >
                        Heading 2
                      </button>
                      <button
                        type="button"
                        className={`ed-file-item${paragraphValue() === "3" ? " active" : ""}`}
                        role="menuitem"
                        onClick={() => {
                          setParagraphStyle("3");
                          setStyleMenuOpen(false);
                        }}
                      >
                        Heading 3
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <span className="toolbar-sep" />

              <div className="toolbar-group">
                <button
                  type="button"
                  className={`tb-b${editor?.isActive("bold") ? " active" : ""}`}
                  onClick={() => editor?.chain().focus().toggleBold().run()}
                  disabled={locked}
                  aria-label="Bold"
                >
                  B
                </button>
                <button
                  type="button"
                  className={`tb-i${editor?.isActive("italic") ? " active" : ""}`}
                  onClick={() => editor?.chain().focus().toggleItalic().run()}
                  disabled={locked}
                  aria-label="Italic"
                >
                  I
                </button>
                <button
                  type="button"
                  className={`tb-u${editor?.isActive("underline") ? " active" : ""}`}
                  onClick={() => editor?.chain().focus().toggleUnderline().run()}
                  disabled={locked}
                  aria-label="Underline"
                >
                  U
                </button>
                <button
                  type="button"
                  className={`tb-s${editor?.isActive("strike") ? " active" : ""}`}
                  onClick={() => editor?.chain().focus().toggleStrike().run()}
                  disabled={locked}
                  aria-label="Strikethrough"
                >
                  S
                </button>
                <button
                  type="button"
                  className={`tb-o${editor?.isActive("overline") ? " active" : ""}`}
                  onClick={() => editor?.chain().focus().toggleMark("overline").run()}
                  disabled={locked}
                  aria-label="Overline"
                >
                  O
                </button>
              </div>

              <span className="toolbar-sep" />

              <div className="toolbar-group">
                <span className="toolbar-label">Color</span>
                <select
                  className="toolbar-select"
                  aria-label="Text color"
                  value={currentColor}
                  onChange={(e) => setTextStyle({ color: e.target.value })}
                  disabled={locked}
                >
                  <option value="">Default</option>
                  {TEXT_COLORS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                  {currentColor && !TEXT_COLORS.some((item) => item.value === currentColor) && (
                    <option value={currentColor}>Custom</option>
                  )}
                </select>
                <input
                  type="color"
                  className="toolbar-color"
                  value={/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(currentColor) ? currentColor : "#171717"}
                  onChange={(e) => setTextStyle({ color: e.target.value })}
                  disabled={locked}
                  aria-label="Custom text color"
                />

                <span className="toolbar-label">Highlight</span>
                <select
                  className="toolbar-select"
                  aria-label="Highlight"
                  value={currentHighlight}
                  onChange={(e) => applyHighlight(e.target.value)}
                  disabled={locked}
                >
                  {HIGHLIGHTS.map((item) => (
                    <option key={item.label} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                  {currentHighlight && !HIGHLIGHTS.some((item) => item.value === currentHighlight) && (
                    <option value={currentHighlight}>Custom</option>
                  )}
                </select>
              </div>

              <div className="toolbar-group">
                <button
                  type="button"
                  className={`tb-icon${editor?.isActive("bulletList") ? " active" : ""}`}
                  onClick={() => editor?.chain().focus().toggleBulletList().run()}
                  disabled={locked}
                  aria-label="Bullet list"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <circle cx="4" cy="6" r="1.6" />
                    <circle cx="4" cy="12" r="1.6" />
                    <circle cx="4" cy="18" r="1.6" />
                    <rect x="8" y="5" width="13" height="2" rx="0.5" />
                    <rect x="8" y="11" width="13" height="2" rx="0.5" />
                    <rect x="8" y="17" width="13" height="2" rx="0.5" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={`tb-icon${editor?.isActive("orderedList") ? " active" : ""}`}
                  onClick={() => editor?.chain().focus().toggleOrderedList().run()}
                  disabled={locked}
                  aria-label="Numbered list"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <text x="1" y="8" fontSize="7" fontFamily="Arial, sans-serif">1</text>
                    <text x="1" y="14.5" fontSize="7" fontFamily="Arial, sans-serif">2</text>
                    <text x="1" y="21" fontSize="7" fontFamily="Arial, sans-serif">3</text>
                    <rect x="9" y="5" width="12" height="2" rx="0.5" />
                    <rect x="9" y="11.5" width="12" height="2" rx="0.5" />
                    <rect x="9" y="18" width="12" height="2" rx="0.5" />
                  </svg>
                </button>
              </div>
              </div>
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