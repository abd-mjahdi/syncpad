import * as Y from "yjs";
import { Awareness, removeAwarenessStates } from "y-protocols/awareness";
import { messageYjsSyncStep1 } from "y-protocols/sync";
import Document from "../models/Document.js";
import {
  createDocumentFromRecord,
  replaceYDocContent,
  snapshotYDoc,
} from "./documentYjs.js";
import {
  encodeAwareness,
  encodeSyncStep1,
  encodeUpdate,
  readYjsMessage,
  toUint8Array,
} from "./protocol.js";

const PERSIST_DELAY_MS = 300;
const MAX_MESSAGE_BYTES = 8 * 1024 * 1024;

const sessions = new Map();
const chains = new Map();

function withLock(documentId, fn) {
  const previous = chains.get(documentId) || Promise.resolve();
  const run = previous.then(() => fn(), () => fn());
  chains.set(
    documentId,
    run.then(
      () => {},
      () => {}
    )
  );
  return run;
}

function broadcast(session, origin, bytes) {
  for (const client of session.sockets) {
    if (client !== origin && client.connected) {
      client.emit("yjs-message", bytes);
    }
  }
}

function enqueuePersist(session) {
  const run = session.persistQueue.catch(() => {}).then(async () => {
    while (session.dirty) {
      session.dirty = false;
      const yjsState = Buffer.from(Y.encodeStateAsUpdate(session.ydoc));
      const $set = { yjsState };
      try {
        $set.content = snapshotYDoc(session.ydoc);
      } catch (error) {
        console.error("Could not snapshot collaborative document", session.documentId, error);
      }
      await Document.updateOne({ _id: session.documentId }, { $set });
    }
  });
  session.persistQueue = run;
  return run;
}

function schedulePersist(session) {
  session.dirty = true;
  clearTimeout(session.persistTimer);
  session.persistTimer = setTimeout(() => {
    if (!sessions.has(session.documentId)) return;
    enqueuePersist(session).catch((error) => {
      console.error("Could not save collaborative document", session.documentId, error);
    });
  }, PERSIST_DELAY_MS);
}

function persistNow(session) {
  session.dirty = true;
  clearTimeout(session.persistTimer);
  return enqueuePersist(session);
}

function onDocUpdate(session, update, origin) {
  broadcast(session, origin, encodeUpdate(update));
  schedulePersist(session);
}

function onAwarenessUpdate(session, added, updated, removed, origin) {
  if (origin && session.sockets.has(origin)) {
    let ids = session.controlled.get(origin);
    if (!ids) {
      ids = new Set();
      session.controlled.set(origin, ids);
    }
    for (const id of added) ids.add(id);
    for (const id of removed) ids.delete(id);
  }

  const changed = [...added, ...updated, ...removed];
  if (changed.length === 0) return;
  broadcast(session, origin, encodeAwareness(session.awareness, changed));
}

function destroySession(session) {
  clearTimeout(session.persistTimer);
  session.ydoc.off("update", session.onUpdate);
  session.awareness.off("update", session.onAwareness);
  session.sockets.clear();
  session.awareness.destroy();
  session.ydoc.destroy();
  sessions.delete(session.documentId);
}

async function ensureSession(documentId) {
  const existing = sessions.get(documentId);
  if (existing) return existing;

  const record = await Document.findById(documentId).select("+yjsState");
  if (!record) {
    throw { status: 404, message: "Document not found" };
  }

  const created = createDocumentFromRecord({
    yjsState: record.yjsState,
    content: record.content,
  });

  const session = {
    documentId,
    ydoc: created.ydoc,
    awareness: new Awareness(created.ydoc),
    sockets: new Set(),
    controlled: new Map(),
    dirty: false,
    persistTimer: null,
    persistQueue: Promise.resolve(),
    onUpdate: null,
    onAwareness: null,
  };

  session.onUpdate = (update, origin) => onDocUpdate(session, update, origin);
  session.onAwareness = ({ added, updated, removed }, origin) => {
    onAwarenessUpdate(session, added, updated, removed, origin);
  };

  session.ydoc.on("update", session.onUpdate);
  session.awareness.on("update", session.onAwareness);
  sessions.set(documentId, session);

  if (created.seeded) {
    await persistNow(session);
  }

  return session;
}

export function bindSocket(socket, documentId) {
  return withLock(documentId, async () => {
    const session = await ensureSession(documentId);
    session.sockets.add(socket);
    socket.currentDocumentId = documentId;

    const ids = [...session.awareness.getStates().keys()];
    if (ids.length > 0) {
      socket.emit("yjs-message", encodeAwareness(session.awareness, ids));
    }

    return session;
  });
}

export function unbindSocket(socket) {
  const documentId = socket.currentDocumentId;
  if (!documentId) return Promise.resolve();

  return withLock(documentId, async () => {
    const session = sessions.get(documentId);
    socket.currentDocumentId = null;
    if (!session) return;

    session.sockets.delete(socket);
    const controlled = session.controlled.get(socket);
    session.controlled.delete(socket);
    if (controlled && controlled.size > 0) {
      removeAwarenessStates(session.awareness, [...controlled], null);
    }

    if (session.sockets.size > 0) return;

    try {
      await persistNow(session);
    } catch (error) {
      console.error("Could not save collaborative document", documentId, error);
    }

    if (session.sockets.size === 0 && sessions.get(documentId) === session) {
      destroySession(session);
    }
  });
}

export function handleYjsMessage(socket, data) {
  const session = socket.currentDocumentId
    ? sessions.get(socket.currentDocumentId)
    : null;
  if (!session || !session.sockets.has(socket)) return;
  if (socket.documentPermission !== "owner" && socket.documentPermission !== "editor") return;

  const bytes = toUint8Array(data);
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MESSAGE_BYTES) return;

  try {
    const result = readYjsMessage(session.ydoc, session.awareness, bytes, socket);
    if (result.reply) socket.emit("yjs-message", result.reply);
    if (result.syncType === messageYjsSyncStep1) {
      socket.emit("yjs-message", encodeSyncStep1(session.ydoc));
    }
  } catch (error) {
    console.error("Rejected collaboration message", error);
  }
}

export function replaceDocumentContent(documentId, content) {
  const id = String(documentId);
  return withLock(id, async () => {
    const session = await ensureSession(id);
    try {
      replaceYDocContent(session.ydoc, content);
      await persistNow(session);
      return snapshotYDoc(session.ydoc);
    } finally {
      if (session.sockets.size === 0 && sessions.get(id) === session) {
        destroySession(session);
      }
    }
  });
}

export function canEdit(socket) {
  return socket.documentPermission === "owner" || socket.documentPermission === "editor";
}
