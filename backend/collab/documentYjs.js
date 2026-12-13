import * as Y from "yjs";
import { Node } from "@tiptap/pm/model";
import {
  prosemirrorJSONToYDoc,
  updateYFragment,
  yDocToProsemirrorJSON,
} from "@tiptap/y-tiptap";
import { EMPTY_TIPTAP_DOC, normalizeTiptapContent } from "../utils/tiptapContent.js";
import { YJS_FRAGMENT, getEditorSchema } from "./editorSchema.js";

// Local editor transactions are written with this origin. It is not a socket,
// so the resulting update is broadcast to every connected client.
export const SERVER_ORIGIN = Symbol("server");

function storedBytes(value) {
  if (!value) return null;
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    return value.byteLength ? new Uint8Array(value) : null;
  }
  if (value.buffer && value.byteLength) {
    return new Uint8Array(value.buffer, value.byteOffset || 0, value.byteLength);
  }
  return null;
}

function seedYDoc(ydoc, content) {
  const json = normalizeTiptapContent(content ?? EMPTY_TIPTAP_DOC);
  const seeded = prosemirrorJSONToYDoc(getEditorSchema(), json, YJS_FRAGMENT);
  Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(seeded));
  seeded.destroy();
}

export function createDocumentFromRecord({ yjsState, content } = {}) {
  const ydoc = new Y.Doc();
  const bytes = storedBytes(yjsState);

  if (bytes) {
    Y.applyUpdate(ydoc, bytes);
    return { ydoc, seeded: false };
  }

  try {
    seedYDoc(ydoc, content);
  } catch {
    seedYDoc(ydoc, EMPTY_TIPTAP_DOC);
  }

  return { ydoc, seeded: true };
}

// Replaces the shared fragment in one transaction. Clients receive the Yjs
// update for that transaction, not a fresh copy of the whole document.
export function replaceYDocContent(ydoc, content) {
  const json = normalizeTiptapContent(content);
  const node = Node.fromJSON(getEditorSchema(), json);
  const fragment = ydoc.getXmlFragment(YJS_FRAGMENT);

  ydoc.transact(() => {
    if (fragment.length > 0) {
      fragment.delete(0, fragment.length);
    }
    updateYFragment(ydoc, fragment, node, {
      mapping: new Map(),
      isOMark: new Map(),
    });
  }, SERVER_ORIGIN);

  return json;
}

export function snapshotYDoc(ydoc) {
  return normalizeTiptapContent(yDocToProsemirrorJSON(ydoc, YJS_FRAGMENT));
}
