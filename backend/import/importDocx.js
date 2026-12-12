import mammoth from "mammoth";
import { htmlToTiptap } from "./htmlToTiptap.js";
import { sanitizeFilename } from "../export/tiptapSnapshot.js";

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const isDocxFile = ({ originalname, mimetype } = {}) => {
  const name = String(originalname || "").toLowerCase();
  if (!name.endsWith(".docx")) return false;
  const type = String(mimetype || "").toLowerCase();
  return (
    !type ||
    type === DOCX_MIME ||
    type === "application/octet-stream" ||
    type === "application/zip"
  );
};

export const titleFromFilename = (originalname) => {
  const base = String(originalname || "")
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    .replace(/\.docx$/i, "");
  return sanitizeFilename(base);
};

export const importDocxBuffer = async (buffer) => {
  if (!buffer || !buffer.length) {
    throw {
      status: 400,
      message: "The uploaded Word file is empty",
    };
  }

  let html;
  try {
    const result = await mammoth.convertToHtml(
      { buffer },
      {
        convertImage: () => [],
        styleMap: [
          "u => u",
          "strike => s",
          "b => strong",
          "i => em",
        ],
      }
    );
    html = result.value;
  } catch {
    throw {
      status: 400,
      message: "Could not read this Word file",
    };
  }

  return htmlToTiptap(html);
};
