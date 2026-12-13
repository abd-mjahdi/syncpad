import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as Y from "yjs";
import { EditorState } from "@tiptap/pm/state";
import {
  initProseMirrorDoc,
  prosemirrorJSONToYDoc,
  updateYFragment,
  yDocToProsemirrorJSON,
} from "@tiptap/y-tiptap";
import { messageYjsSyncStep1, messageYjsSyncStep2 } from "y-protocols/sync";
import { YJS_FRAGMENT, getEditorSchema } from "./editorSchema.js";
import { createDocumentFromRecord, replaceYDocContent, snapshotYDoc } from "./documentYjs.js";
import { encodeSyncStep1, encodeUpdate, readYjsMessage } from "./protocol.js";

const schema = getEditorSchema();

function paragraph(text, marks) {
  const node = { type: "text", text };
  if (marks) node.marks = marks;
  return { type: "paragraph", content: [node] };
}

function doc(...blocks) {
  return { type: "doc", content: blocks };
}

function plainText(value) {
  if (!value) return "";
  if (typeof value.text === "string") return value.text;
  if (Array.isArray(value)) return value.map(plainText).join("");
  if (Array.isArray(value.content)) return value.content.map(plainText).join("");
  return "";
}

function openBinding(snapshot) {
  const ydoc = new Y.Doc();
  Y.applyUpdate(ydoc, snapshot);
  const fragment = ydoc.getXmlFragment(YJS_FRAGMENT);
  const initial = initProseMirrorDoc(fragment, schema);
  return {
    ydoc,
    fragment,
    doc: initial.doc,
    meta: initial.meta,
  };
}

function forkDocument(json) {
  const seeded = prosemirrorJSONToYDoc(schema, json, YJS_FRAGMENT);
  const snapshot = Y.encodeStateAsUpdate(seeded);
  seeded.destroy();
  return {
    snapshot,
    open() {
      return openBinding(snapshot);
    },
  };
}

// The editor binding calls updateYFragment for each local transaction.
// The transaction's steps are the edit. Only the Yjs update those steps
// produce is what another client has to apply.
function applyTransaction(binding, build) {
  const state = EditorState.create({ schema, doc: binding.doc });
  const tr = build(state.tr);
  assert.ok(tr.steps.length > 0, "expected a ProseMirror step");
  assert.equal(tr.steps[0].toJSON().stepType, "replace");

  const updates = [];
  const onUpdate = (update) => updates.push(update);
  binding.ydoc.on("update", onUpdate);
  updateYFragment(binding.ydoc, binding.fragment, tr.doc, binding.meta);
  binding.ydoc.off("update", onUpdate);
  binding.doc = tr.doc;

  assert.ok(updates.length > 0, "expected a Yjs update from the step");
  return updates;
}

function syncFrom(target, source) {
  const missing = Y.encodeStateAsUpdate(source, Y.encodeStateVector(target));
  if (missing.byteLength > 0) Y.applyUpdate(target, missing);
}

test("shared mark and protocol files stay identical on the client and server", () => {
  const pairs = [
    ["backend/collab/marks.js", "frontend/src/editor/marks.js"],
    ["backend/collab/protocol.js", "frontend/src/collab/protocol.js"],
  ];

  for (const [left, right] of pairs) {
    const root = new URL("../../", import.meta.url);
    assert.equal(
      readFileSync(new URL(left, root), "utf8"),
      readFileSync(new URL(right, root), "utf8"),
      `${left} drifted from ${right}`
    );
  }
});

test("seeding from JSON round-trips formatted text and does not duplicate on reload", () => {
  const content = doc(
    paragraph("Hello", [
      { type: "bold" },
      { type: "textStyle", attrs: { color: "#b91c1c", fontSize: "18px", fontFamily: "Georgia, serif" } },
      { type: "highlight", attrs: { color: "#fff3a0" } },
      { type: "overline" },
    ]),
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Title" }],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [paragraph("One")],
        },
      ],
    }
  );

  const created = createDocumentFromRecord({ content });
  assert.equal(created.seeded, true);
  const first = snapshotYDoc(created.ydoc);
  assert.equal(plainText(first), "HelloTitleOne");
  const helloMarks = first.content[0].content[0].marks;
  assert.equal(helloMarks.some((mark) => mark.type === "bold"), true);
  assert.equal(helloMarks.some((mark) => mark.type === "overline"), true);
  assert.deepEqual(
    helloMarks.find((mark) => mark.type === "textStyle")?.attrs,
    { color: "#b91c1c", fontSize: "18px", fontFamily: "Georgia, serif" }
  );
  assert.equal(
    helloMarks.find((mark) => mark.type === "highlight")?.attrs?.color,
    "#fff3a0"
  );
  assert.equal(first.content[1].type, "heading");
  assert.equal(first.content[2].type, "bulletList");

  const stored = Y.encodeStateAsUpdate(created.ydoc);
  const reloaded = createDocumentFromRecord({
    yjsState: stored,
    content,
  });
  assert.equal(reloaded.seeded, false);
  assert.equal(plainText(snapshotYDoc(reloaded.ydoc)), "HelloTitleOne");
  created.ydoc.destroy();
  reloaded.ydoc.destroy();
});

test("a ProseMirror step syncs as an incremental update", () => {
  const blocks = [];
  for (let index = 0; index < 30; index += 1) {
    blocks.push(paragraph(`Paragraph ${index} stays in the document while one character changes.`));
  }
  const shared = forkDocument(doc(...blocks));
  const author = shared.open();
  const peer = shared.open();

  const updates = applyTransaction(author, (tr) => tr.insertText("X", 1));
  const incrementalBytes = updates.reduce((sum, update) => sum + update.byteLength, 0);
  const fullBytes = Y.encodeStateAsUpdate(author.ydoc).byteLength;
  assert.ok(incrementalBytes < fullBytes / 2, "the step update should be smaller than the full document");

  for (const update of updates) Y.applyUpdate(peer.ydoc, update);
  assert.equal(
    JSON.stringify(yDocToProsemirrorJSON(peer.ydoc, YJS_FRAGMENT)),
    JSON.stringify(yDocToProsemirrorJSON(author.ydoc, YJS_FRAGMENT))
  );
  assert.equal(plainText(yDocToProsemirrorJSON(peer.ydoc, YJS_FRAGMENT)).startsWith("XParagraph 0"), true);

  author.ydoc.destroy();
  peer.ydoc.destroy();
});

test("concurrent inserts and a concurrent delete converge in either order", () => {
  const shared = forkDocument(doc(paragraph("Hello"), paragraph("Keep")));
  const left = shared.open();
  const right = shared.open();
  const server = new Y.Doc();
  Y.applyUpdate(server, shared.snapshot);

  const leftUpdates = applyTransaction(left, (tr) => tr.insertText("A", 1));
  const rightUpdates = applyTransaction(right, (tr) => tr.insertText("B", 1));

  for (const update of rightUpdates) Y.applyUpdate(server, update);
  for (const update of leftUpdates) Y.applyUpdate(server, update);
  for (const update of leftUpdates) Y.applyUpdate(server, update);

  const reversed = new Y.Doc();
  Y.applyUpdate(reversed, shared.snapshot);
  for (const update of leftUpdates) Y.applyUpdate(reversed, update);
  for (const update of rightUpdates) Y.applyUpdate(reversed, update);

  syncFrom(left.ydoc, server);
  syncFrom(right.ydoc, server);

  const merged = plainText(snapshotYDoc(server));
  assert.equal(plainText(snapshotYDoc(left.ydoc)), merged);
  assert.equal(plainText(snapshotYDoc(right.ydoc)), merged);
  assert.equal(plainText(snapshotYDoc(reversed)), merged);
  assert.equal(merged.includes("A"), true);
  assert.equal(merged.includes("B"), true);
  assert.equal(merged.includes("Hello"), true);
  assert.equal(merged.includes("Keep"), true);

  const deleter = shared.open();
  const inserter = shared.open();
  const deleteUpdates = applyTransaction(deleter, (tr) => tr.delete(1, 6));
  const insertUpdates = applyTransaction(inserter, (tr) => tr.insertText("!", 6));
  const branch = new Y.Doc();
  Y.applyUpdate(branch, shared.snapshot);
  for (const update of insertUpdates) Y.applyUpdate(branch, update);
  for (const update of deleteUpdates) Y.applyUpdate(branch, update);
  syncFrom(deleter.ydoc, branch);
  syncFrom(inserter.ydoc, branch);

  const afterDelete = plainText(snapshotYDoc(branch));
  assert.equal(plainText(snapshotYDoc(deleter.ydoc)), afterDelete);
  assert.equal(plainText(snapshotYDoc(inserter.ydoc)), afterDelete);
  assert.equal(afterDelete.includes("!"), true);
  assert.equal(afterDelete.includes("Hello"), false);
  assert.equal(afterDelete.includes("Keep"), true);

  left.ydoc.destroy();
  right.ydoc.destroy();
  server.destroy();
  reversed.destroy();
  deleter.ydoc.destroy();
  inserter.ydoc.destroy();
  branch.destroy();
});

test("a client catches up after reconnecting and duplicate updates are ignored", () => {
  const shared = forkDocument(doc(paragraph("Alpha")));
  const server = new Y.Doc();
  Y.applyUpdate(server, shared.snapshot);
  const author = shared.open();
  const offline = new Y.Doc();

  const updates = applyTransaction(author, (tr) => tr.insertText("Z", 6));
  for (const update of updates) {
    const message = encodeUpdate(update);
    const first = readYjsMessage(server, null, message, "author");
    const second = readYjsMessage(server, null, message, "author");
    assert.equal(first.reply, null);
    assert.equal(second.reply, null);
  }

  const step1 = encodeSyncStep1(offline);
  const response = readYjsMessage(server, null, step1, offline);
  assert.equal(response.syncType, messageYjsSyncStep1);
  assert.ok(response.reply);
  const caughtUp = readYjsMessage(offline, null, response.reply, server);
  assert.equal(caughtUp.syncType, messageYjsSyncStep2);

  const serverStep1 = encodeSyncStep1(server);
  const clientReply = readYjsMessage(offline, null, serverStep1, server);
  assert.equal(clientReply.syncType, messageYjsSyncStep1);
  readYjsMessage(server, null, clientReply.reply, offline);

  assert.equal(plainText(snapshotYDoc(offline)), plainText(snapshotYDoc(server)));
  assert.equal(plainText(snapshotYDoc(server)).includes("Z"), true);

  author.ydoc.destroy();
  offline.destroy();
  server.destroy();
});

test("replacing document content updates the fragment once", () => {
  const created = createDocumentFromRecord({
    content: doc(paragraph("Old")),
  });
  const before = plainText(snapshotYDoc(created.ydoc));
  assert.equal(before, "Old");

  const updates = [];
  created.ydoc.on("update", (update) => updates.push(update));
  replaceYDocContent(created.ydoc, doc({
    type: "heading",
    attrs: { level: 1 },
    content: [{ type: "text", text: "New" }],
  }));

  assert.equal(plainText(snapshotYDoc(created.ydoc)), "New");
  assert.equal(snapshotYDoc(created.ydoc).content[0].type, "heading");
  assert.ok(updates.length > 0);

  const peer = new Y.Doc();
  Y.applyUpdate(peer, Y.encodeStateAsUpdate(created.ydoc));
  const peerBefore = Y.encodeStateAsUpdate(peer).byteLength;
  for (const update of updates) Y.applyUpdate(peer, update);
  assert.equal(Y.encodeStateAsUpdate(peer).byteLength, peerBefore);
  assert.equal(plainText(snapshotYDoc(peer)), "New");

  created.ydoc.destroy();
  peer.destroy();
});
