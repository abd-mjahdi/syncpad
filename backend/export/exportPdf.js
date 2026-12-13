import PDFDocument from "pdfkit";
import {
  getRunStyle,
  parseFontSize,
  tiptapToBlocks,
} from "./tiptapSnapshot.js";

const PAGE_MARGIN = 72;
const DEFAULT_COLOR = "#171717";

const pdfFont = ({ bold, italic, code, fontFamily }) => {
  const family = fontFamily || "";
  const mono = code || /courier/i.test(family);
  const serif = !mono && /times|georgia/i.test(family);

  if (mono) {
    if (bold && italic) return "Courier-BoldOblique";
    if (bold) return "Courier-Bold";
    if (italic) return "Courier-Oblique";
    return "Courier";
  }

  if (serif) {
    if (bold && italic) return "Times-BoldItalic";
    if (bold) return "Times-Bold";
    if (italic) return "Times-Italic";
    return "Times-Roman";
  }

  if (bold && italic) return "Helvetica-BoldOblique";
  if (bold) return "Helvetica-Bold";
  if (italic) return "Helvetica-Oblique";
  return "Helvetica";
};

const hexColor = (value) => {
  if (!value) return DEFAULT_COLOR;
  const hex = String(value).trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex)) return hex;
  return DEFAULT_COLOR;
};

const writeRuns = (doc, runs, { indent = 0, baseSize = 11, continuedWidth }) => {
  const left = PAGE_MARGIN + indent * 18;
  const width = continuedWidth - indent * 18;
  const startY = doc.y;

  if (!runs.length) {
    doc.font("Helvetica").fontSize(baseSize).text(" ", left, startY, {
      width,
    });
    return;
  }

  runs.forEach((run, index) => {
    const style = getRunStyle(run.marks);
    const size = parseFontSize(style.fontSize, baseSize * (96 / 72));
    const fontSize = Math.max(8, size * 0.75);

    doc
      .font(pdfFont(style))
      .fontSize(fontSize)
      .fillColor(hexColor(style.color));

    doc.text(run.text || " ", index === 0 ? left : undefined, index === 0 ? startY : undefined, {
      width,
      continued: index < runs.length - 1,
      underline: style.underline,
      strike: style.strike,
      lineGap: 3,
    });
  });

  if (runs.length) {
    doc.text("", { continued: false });
  }
};

export const exportPdfBuffer = ({ title, content }) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "LETTER",
      margins: {
        top: PAGE_MARGIN,
        bottom: PAGE_MARGIN,
        left: PAGE_MARGIN,
        right: PAGE_MARGIN,
      },
      info: {
        Title: title,
        Creator: "SyncPad",
      },
    });

    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const contentWidth =
      doc.page.width - doc.page.margins.left - doc.page.margins.right;

    const blocks = tiptapToBlocks(content);

    for (const block of blocks) {
      if (block.type === "horizontalRule") {
        const y = doc.y + 6;
        doc
          .moveTo(PAGE_MARGIN, y)
          .lineTo(PAGE_MARGIN + contentWidth, y)
          .strokeColor("#d4d4d4")
          .stroke();
        doc.moveDown(1);
        continue;
      }

      if (block.type === "codeBlock") {
        doc
          .font("Courier")
          .fontSize(10)
          .fillColor(DEFAULT_COLOR)
          .text(block.text || " ", PAGE_MARGIN + block.indent * 18, doc.y, {
            width: contentWidth - block.indent * 18,
          });
        doc.moveDown(0.6);
        continue;
      }

      const headingSizes = { 1: 20, 2: 16, 3: 14, 4: 12, 5: 11, 6: 11 };
      const baseSize =
        block.type === "heading" ? headingSizes[block.level] || 14 : 11;
      const indent = (block.indent || 0) + (block.quote ? 1 : 0);
      let runs = block.runs || [{ text: "", marks: [] }];

      if (block.list) {
        const marker =
          block.list.kind === "ordered" ? `${block.list.index}. ` : "• ";
        runs = [{ text: marker, marks: [] }, ...runs];
      }

      if (block.type === "heading") {
        runs = runs.map((run) => ({
          ...run,
          marks: [...(run.marks || []), { type: "bold" }],
        }));
      }

      writeRuns(doc, runs, {
        indent,
        baseSize,
        continuedWidth: contentWidth,
      });
      doc.moveDown(block.type === "heading" ? 0.45 : 0.35);
    }

    doc.end();
  });
