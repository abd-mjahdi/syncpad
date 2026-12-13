import { Awareness } from "y-protocols/awareness";
import { messageYjsSyncStep2 } from "y-protocols/sync";
import {
  REMOTE_ORIGIN,
  encodeAwareness,
  encodeSyncStep1,
  encodeUpdate,
  readYjsMessage,
} from "./protocol.js";

// Forwards Yjs updates and awareness over the shared Socket.IO connection.
// The editor binding turns each local ProseMirror transaction into a Yjs
// update. This provider sends that update, not the full document.
export function createCollabConnection({ socket, ydoc, onSynced }) {
  const awareness = new Awareness(ydoc);
  let synced = false;

  const send = (bytes) => {
    if (socket.connected) socket.emit("yjs-message", bytes);
  };

  const onDocUpdate = (update, origin) => {
    if (origin === REMOTE_ORIGIN) return;
    send(encodeUpdate(update));
  };

  const onAwareness = ({ added, updated, removed }, origin) => {
    if (origin === REMOTE_ORIGIN) return;
    const changed = added.concat(updated, removed);
    if (changed.length === 0) return;
    send(encodeAwareness(awareness, changed));
  };

  const onMessage = (data) => {
    let result;
    try {
      result = readYjsMessage(ydoc, awareness, data, REMOTE_ORIGIN);
    } catch (error) {
      console.error("Could not read collaboration message", error);
      return;
    }

    if (result.reply) send(result.reply);
    if (result.syncType === messageYjsSyncStep2 && !synced) {
      synced = true;
      onSynced?.();
    }
  };

  ydoc.on("update", onDocUpdate);
  awareness.on("update", onAwareness);
  socket.on("yjs-message", onMessage);

  return {
    awareness,
    provider: { awareness },
    startSync() {
      send(encodeSyncStep1(ydoc));
      if (awareness.getLocalState() != null) {
        send(encodeAwareness(awareness, [awareness.clientID]));
      }
    },
    destroy() {
      ydoc.off("update", onDocUpdate);
      awareness.off("update", onAwareness);
      socket.off("yjs-message", onMessage);
      awareness.setLocalState(null);
    },
  };
}
