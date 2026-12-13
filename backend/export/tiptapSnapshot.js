import {
  EMPTY_TIPTAP_DOC,
  isTiptapDoc,
  normalizeTiptapContent,
} from "../utils/tiptapContent.js";

export const EXPORT_FORMATS = {
  pdf: {
    extension: "pdf",
    mimeType: "application/pdf",
  },
  docx: {
    extension: "docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
};

export const isExportFormat = (format) =>
  Boolean(format && EXPORT_FORMATS[String(format).toLowerCase()]);

export const sanitizeFilename = (title) => {
  const cleaned = String(title || "Untitled")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

  return cleaned || "Untitled";
};

export const resolveExportSnapshot = ({ document, snapshot = {} } = {}) => {
  const title =
    snapshot.title !== undefined
      ? String(snapshot.title).trim() || "Untitled document"
      : document?.title || "Untitled document";

  if (snapshot.content !== undefined) {
    return {
      title,
      content: normalizeTiptapContent(snapshot.content),
    };
  }

  if (isTiptapDoc(document?.content)) {
    return { title, content: document.content };
  }

  if (document?.content == null || document?.content === "") {
    return { title, content: EMPTY_TIPTAP_DOC };
  }

  throw {
    status: 400,
    message: "Document content must be TipTap JSON to export",
  };
};

const collectRuns = (node) => {
  const runs = [];

  const walk = (current) => {
    if (!current) return;

    if (current.type === "text") {
      runs.push({
        text: current.text || "",
        marks: current.marks || [],
      });
      return;
    }

    if (current.type === "hardBreak") {
      runs.push({ text: "\n", marks: [] });
      return;
    }

    for (const child of current.content || []) {
      walk(child);
    }
  };

  walk(node);
  return runs.length ? runs : [{ text: "", marks: [] }];
};

export const getRunStyle = (marks = []) => {
  const style = {
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    color: null,
    fontSize: null,
    fontFamily: null,
    highlight: null,
    code: false,
  };

  for (const mark of marks) {
    if (mark.type === "bold") style.bold = true;
    if (mark.type === "italic") style.italic = true;
    if (mark.type === "underline") style.underline = true;
    if (mark.type === "strike") style.strike = true;
    if (mark.type === "code") style.code = true;
    if (mark.type === "textStyle") {
      style.color = mark.attrs?.color || style.color;
      style.fontSize = mark.attrs?.fontSize || style.fontSize;
      style.fontFamily = mark.attrs?.fontFamily || style.fontFamily;
    }
    if (mark.type === "highlight") {
      style.highlight = mark.attrs?.color || style.highlight;
    }
  }

  return style;
};

export const parseFontSize = (value, fallback = 16) => {
  if (!value) return fallback;
  const match = String(value).match(/(\d+(\.\d+)?)/);
  return match ? Number(match[1]) : fallback;
};

const blocksFromNode = (node, indent = 0) => {
  if (!node) return [];

  switch (node.type) {
    case "paragraph":
      return [{ type: "paragraph", indent, runs: collectRuns(node) }];
    case "heading":
      return [
        {
          type: "heading",
          level: Math.min(Math.max(node.attrs?.level || 1, 1), 6),
          indent,
          runs: collectRuns(node),
        },
      ];
    case "blockquote":
      return (node.content || []).flatMap((child) =>
        blocksFromNode(child, indent + 1).map((block) => ({
          ...block,
          quote: true,
        }))
      );
    case "codeBlock":
      return [
        {
          type: "codeBlock",
          indent,
          text: (node.content || []).map((child) => child.text || "").join(""),
        },
      ];
    case "horizontalRule":
      return [{ type: "horizontalRule", indent }];
    case "bulletList":
      return (node.content || []).flatMap((item) =>
        listItemBlocks(item, indent, "bullet")
      );
    case "orderedList":
      return (node.content || []).map((item, index) =>
        listItemBlocks(item, indent, "ordered", index + 1)
      ).flat();
    default:
      return (node.content || []).flatMap((child) =>
        blocksFromNode(child, indent)
      );
  }
};

const listItemBlocks = (item, indent, kind, index = 1) => {
  const children = item.content || [];
  const blocks = [];

  children.forEach((child, childIndex) => {
    if (child.type === "bulletList" || child.type === "orderedList") {
      blocks.push(...blocksFromNode(child, indent + 1));
      return;
    }

    const inner = blocksFromNode(child, indent);
    inner.forEach((block, blockIndex) => {
      if (childIndex === 0 && blockIndex === 0) {
        blocks.push({
          ...block,
          list: { kind, index },
        });
      } else {
        blocks.push(block);
      }
    });
  });

  return blocks;
};

export const tiptapToBlocks = (doc) => {
  const content = isTiptapDoc(doc) ? doc : EMPTY_TIPTAP_DOC;
  return (content.content || []).flatMap((node) => blocksFromNode(node));
};
