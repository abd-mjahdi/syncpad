import "./dom.setup.js";
import assert from "node:assert/strict";
import test from "node:test";
import * as Y from "yjs";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Collaboration from "@tiptap/extension-collaboration";
import { messageYjsSyncStep1 } from "y-protocols/sync";
import { HighlightMark, OverlineMark, TextStyleMark } from "./marks.js";
import { YJS_FRAGMENT } from "./editorSchema.js";
import { createDocumentFromRecord } from "./documentYjs.js";
import { REMOTE_ORIGIN, encodeSyncStep1, encodeUpdate, readYjsMessage } from "./protocol.js";

function countOf(text, needle) {
  return text.split(needle).length - 1;
}

function openEditor(ydoc) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({
    element,
    extensions: [
      StarterKit.configure({ undoRedo: false }),
      TextStyleMark,
      HighlightMark,
      OverlineMark,
      Collaboration.configure({
        document: ydoc,
        field: YJS_FRAGMENT,
      }),
    ],
  });
  ydoc.__editor = editor;
  return editor;
}

function createServer(content) {
  const created = createDocumentFromRecord({ content });
  const listeners = new Set();
  created.ydoc.on("update", (update, origin) => {
    const message = encodeUpdate(update);
    for (const client of listeners) {
      if (client.origin !== origin) client.incoming.push(message);
    }
  });

  return {
    ydoc: created.ydoc,
    connect(client) {
      listeners.add(client);
    },
    receive(client, message) {
      const result = readYjsMessage(created.ydoc, null, message, client.origin);
      const direct = [];
      if (result.reply) direct.push(result.reply);
      if (result.syncType === messageYjsSyncStep1) {
        direct.push(encodeSyncStep1(created.ydoc));
      }
      return direct;
    },
  };
}

function createClient() {
  const ydoc = new Y.Doc();
  const outgoing = [];
  const onUpdate = (update, origin) => {
    if (origin === REMOTE_ORIGIN) return;
    outgoing.push(encodeUpdate(update));
  };
  ydoc.on("update", onUpdate);

  const client = {
    ydoc,
    origin: Symbol("client"),
    incoming: [],
    drain() {
      return outgoing.splice(0);
    },
    destroy() {
      ydoc.off("update", onUpdate);
      ydoc.__editor?.destroy();
      ydoc.destroy();
    },
  };
  return client;
}

function deliver(server, client, messages) {
  const replies = [];
  for (const message of messages) {
    replies.push(...server.receive(client, message));
  }
  for (const message of replies) {
    const result = readYjsMessage(client.ydoc, null, message, REMOTE_ORIGIN);
    if (result.reply) deliver(server, client, [result.reply]);
  }
  for (const message of client.incoming.splice(0)) {
    const result = readYjsMessage(client.ydoc, null, message, REMOTE_ORIGIN);
    if (result.reply) deliver(server, client, [result.reply]);
  }
}

function flush(server, clients) {
  for (let hop = 0; hop < 8; hop += 1) {
    let moved = false;
    for (const client of clients) {
      const outgoing = client.drain();
      if (outgoing.length === 0 && client.incoming.length === 0) continue;
      moved = true;
      deliver(server, client, outgoing);
    }
    if (!moved) return;
  }
}

test("editors converge through Yjs without rewriting the document on open", async () => {
  const server = createServer({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Hello shared" }],
      },
    ],
  });

  const left = createClient();
  const right = createClient();
  server.connect(left);
  server.connect(right);

  deliver(server, left, [encodeSyncStep1(left.ydoc)]);
  deliver(server, right, [encodeSyncStep1(right.ydoc)]);
  flush(server, [left, right]);

  const leftEditor = openEditor(left.ydoc);
  const rightEditor = openEditor(right.ydoc);
  await new Promise((resolve) => setTimeout(resolve, 30));
  flush(server, [left, right]);

  assert.equal(countOf(leftEditor.getText(), "Hello shared"), 1);
  assert.equal(countOf(rightEditor.getText(), "Hello shared"), 1);
  assert.deepEqual(leftEditor.getJSON(), rightEditor.getJSON());
  assert.ok(leftEditor.getJSON().content.length <= 2);

  leftEditor.commands.setTextSelection(1);
  leftEditor.commands.insertContent("A");
  rightEditor.commands.setTextSelection(1);
  rightEditor.commands.insertContent("B");
  flush(server, [left, right]);
  await new Promise((resolve) => setTimeout(resolve, 30));
  flush(server, [left, right]);

  const leftText = leftEditor.getText();
  const rightText = rightEditor.getText();
  assert.equal(leftText, rightText);
  assert.deepEqual(leftEditor.getJSON(), rightEditor.getJSON());
  assert.equal(leftText.includes("A"), true);
  assert.equal(leftText.includes("B"), true);
  assert.equal(countOf(leftText, "Hello shared"), 1);

  left.destroy();
  right.destroy();
  server.ydoc.destroy();
});
