import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";

// Keep backend/collab/protocol.js and frontend/src/collab/protocol.js identical.

export const MESSAGE_SYNC = 0;
export const MESSAGE_AWARENESS = 1;

// Updates applied from the network use this origin so they are not sent again.
export const REMOTE_ORIGIN = Symbol("remote");

export function toUint8Array(data) {
  if (data instanceof Uint8Array) {
    return new Uint8Array(data);
  }

  const bufferApi = globalThis.Buffer;
  if (bufferApi?.isBuffer?.(data)) {
    return new Uint8Array(data);
  }

  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }

  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }

  return new Uint8Array();
}

export function encodeSyncStep1(ydoc) {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(encoder, ydoc);
  return encoding.toUint8Array(encoder);
}

export function encodeUpdate(update) {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeUpdate(encoder, update);
  return encoding.toUint8Array(encoder);
}

export function encodeAwareness(awareness, clients) {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
  encoding.writeVarUint8Array(
    encoder,
    awarenessProtocol.encodeAwarenessUpdate(awareness, clients)
  );
  return encoding.toUint8Array(encoder);
}

// Reads one Socket.IO payload. Sync step 1 produces a step 2 reply.
// The caller sends that reply and, on the server, follows it with its own step 1.
export function readYjsMessage(ydoc, awareness, data, origin) {
  const decoder = decoding.createDecoder(toUint8Array(data));
  const messageType = decoding.readVarUint(decoder);

  if (messageType === MESSAGE_SYNC) {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    const syncType = syncProtocol.readSyncMessage(decoder, encoder, ydoc, origin);
    const reply = encoding.length(encoder) > 1 ? encoding.toUint8Array(encoder) : null;
    return { messageType, syncType, reply };
  }

  if (messageType === MESSAGE_AWARENESS) {
    if (awareness) {
      awarenessProtocol.applyAwarenessUpdate(
        awareness,
        decoding.readVarUint8Array(decoder),
        origin
      );
    }
    return { messageType, syncType: null, reply: null };
  }

  throw new Error("Unknown collaboration message");
}
