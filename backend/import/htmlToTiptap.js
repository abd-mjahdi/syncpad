import { parse } from "node-html-parser";
import { EMPTY_TIPTAP_DOC } from "../utils/tiptapContent.js";

const BLOCK_TAGS = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "hr",
  "div",
  "table",
  "tr",
  "td",
  "th",
  "thead",
  "tbody",
]);

const skipTags = new Set(["script", "style", "head", "meta", "link"]);

const headingLevel = (tag) => Number(tag.slice(1));

const parseStyle = (value) => {
  const style = {};
  if (!value) return style;

  for (const part of String(value).split(";")) {
    const index = part.indexOf(":");
    if (index === -1) continue;
    const key = part.slice(0, index).trim().toLowerCase();
    const val = part.slice(index + 1).trim();
    if (key) style[key] = val;
  }

  return style;
};

const pushMark = (marks, type, attrs) => {
  if (marks.some((mark) => mark.type === type)) {
    if (!attrs) return marks;
    return marks.map((mark) =>
      mark.type === type ? { ...mark, attrs: { ...mark.attrs, ...attrs } } : mark
    );
  }

  return attrs ? [...marks, { type, attrs }] : [...marks, { type }];
};

const marksFromElement = (el, inherited) => {
  let marks = [...inherited];
  const tag = el.tagName?.toLowerCase();
  const style = parseStyle(el.getAttribute?.("style"));

  if (tag === "strong" || tag === "b") marks = pushMark(marks, "bold");
  if (tag === "em" || tag === "i") marks = pushMark(marks, "italic");
  if (tag === "u") marks = pushMark(marks, "underline");
  if (tag === "s" || tag === "strike" || tag === "del") {
    marks = pushMark(marks, "strike");
  }
  if (tag === "code" && el.parentNode?.tagName?.toLowerCase() !== "pre") {
    marks = pushMark(marks, "code");
  }

  const decoration = `${style["text-decoration"] || ""} ${
    style["text-decoration-line"] || ""
  }`.toLowerCase();
  if (decoration.includes("underline")) marks = pushMark(marks, "underline");
  if (decoration.includes("line-through")) marks = pushMark(marks, "strike");
  if (decoration.includes("overline")) marks = pushMark(marks, "overline");
  if (style["font-weight"] && Number(style["font-weight"]) >= 600) {
    marks = pushMark(marks, "bold");
  }
  if (style["font-style"] === "italic") marks = pushMark(marks, "italic");

  const color = style.color;
  const fontSize = style["font-size"];
  const fontFamily = style["font-family"];
  if (color || fontSize || fontFamily) {
    const attrs = {};
    if (color) attrs.color = color;
    if (fontSize) attrs.fontSize = fontSize;
    if (fontFamily) attrs.fontFamily = fontFamily;
    marks = pushMark(marks, "textStyle", attrs);
  }

  const background = style["background-color"];
  if (background && background !== "transparent" && background !== "inherit") {
    marks = pushMark(marks, "highlight", { color: background });
  }

  return marks;
};

const inlineNodes = (nodes, inheritedMarks = []) => {
  const result = [];

  for (const node of nodes || []) {
    if (node.nodeType === 3) {
      const text = node.text || "";
      if (!text) continue;
      const item = { type: "text", text };
      if (inheritedMarks.length) item.marks = inheritedMarks;
      result.push(item);
      continue;
    }

    if (node.nodeType !== 1) continue;

    const tag = node.tagName?.toLowerCase();
    if (!tag || skipTags.has(tag)) continue;
    if (tag === "br") {
      result.push({ type: "hardBreak" });
      continue;
    }
    if (BLOCK_TAGS.has(tag)) continue;

    result.push(...inlineNodes(node.childNodes, marksFromElement(node, inheritedMarks)));
  }

  return result;
};

const paragraphFrom = (el, marks = []) => ({
  type: "paragraph",
  content: inlineNodes(el.childNodes, marks),
});

const codeText = (el) => (el.text || "").replace(/\n$/, "");

const listItems = (el, kind) => {
  const items = [];

  for (const child of el.childNodes || []) {
    if (child.nodeType !== 1) continue;
    const tag = child.tagName?.toLowerCase();
    if (tag !== "li") continue;

    const content = [];
    let pendingInlines = [];

    const flushInlines = () => {
      if (!pendingInlines.length) return;
      content.push({
        type: "paragraph",
        content: inlineNodes(pendingInlines),
      });
      pendingInlines = [];
    };

    for (const inner of child.childNodes || []) {
      if (inner.nodeType === 3) {
        if ((inner.text || "").trim()) pendingInlines.push(inner);
        continue;
      }
      if (inner.nodeType !== 1) continue;
      const innerTag = inner.tagName?.toLowerCase();
      if (innerTag === "ul" || innerTag === "ol") {
        flushInlines();
        content.push(blockFrom(inner));
        continue;
      }
      if (innerTag === "p" || innerTag === "div") {
        flushInlines();
        content.push(paragraphFrom(inner));
        continue;
      }
      pendingInlines.push(inner);
    }

    flushInlines();
    if (!content.length) content.push({ type: "paragraph" });
    items.push({ type: "listItem", content });
  }

  return {
    type: kind === "ol" ? "orderedList" : "bulletList",
    content: items.length ? items : [{ type: "listItem", content: [{ type: "paragraph" }] }],
  };
};

const blockFrom = (el) => {
  const tag = el.tagName?.toLowerCase();

  if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4" || tag === "h5" || tag === "h6") {
    return {
      type: "heading",
      attrs: { level: headingLevel(tag) },
      content: inlineNodes(el.childNodes),
    };
  }

  if (tag === "blockquote") {
    const inner = blocksFromChildren(el.childNodes);
    return {
      type: "blockquote",
      content: inner.length ? inner : [{ type: "paragraph" }],
    };
  }

  if (tag === "pre") {
    return {
      type: "codeBlock",
      content: codeText(el) ? [{ type: "text", text: codeText(el) }] : [],
    };
  }

  if (tag === "hr") return { type: "horizontalRule" };
  if (tag === "ul" || tag === "ol") return listItems(el, tag);

  if (tag === "div" || tag === "table" || tag === "thead" || tag === "tbody") {
    return blocksFromChildren(el.childNodes);
  }

  if (tag === "tr") {
    const cells = (el.childNodes || []).filter(
      (child) =>
        child.nodeType === 1 &&
        ["td", "th"].includes(child.tagName?.toLowerCase())
    );
    const textParts = cells.map((cell) => (cell.text || "").trim()).filter(Boolean);
    return {
      type: "paragraph",
      content: textParts.length
        ? [{ type: "text", text: textParts.join("  ") }]
        : [],
    };
  }

  return paragraphFrom(el);
};

const blocksFromChildren = (nodes) => {
  const blocks = [];
  let pending = [];

  const flushPending = () => {
    if (!pending.length) return;
    const content = inlineNodes(pending);
    if (content.length) {
      blocks.push({ type: "paragraph", content });
    }
    pending = [];
  };

  for (const node of nodes || []) {
    if (node.nodeType === 3) {
      if ((node.text || "").trim()) pending.push(node);
      continue;
    }
    if (node.nodeType !== 1) continue;

    const tag = node.tagName?.toLowerCase();
    if (!tag || skipTags.has(tag)) continue;

    if (tag === "br") {
      flushPending();
      continue;
    }

    if (BLOCK_TAGS.has(tag)) {
      flushPending();
      const block = blockFrom(node);
      if (Array.isArray(block)) blocks.push(...block);
      else if (block) blocks.push(block);
      continue;
    }

    pending.push(node);
  }

  flushPending();
  return blocks;
};

export const htmlToTiptap = (html) => {
  if (!html || !String(html).trim()) {
    return structuredClone(EMPTY_TIPTAP_DOC);
  }

  const root = parse(`<div id="syncpad-import-root">${html}</div>`, {
    comment: false,
  });
  const wrapper = root.querySelector("#syncpad-import-root") || root;
  const content = blocksFromChildren(wrapper.childNodes);

  return {
    type: "doc",
    content: content.length ? content : [{ type: "paragraph" }],
  };
};
