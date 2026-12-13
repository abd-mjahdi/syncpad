import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  BorderStyle,
  ShadingType,
} from "docx";
import {
  getRunStyle,
  parseFontSize,
  tiptapToBlocks,
} from "./tiptapSnapshot.js";

const headingLevels = {
  1: HeadingLevel.HEADING_1,
  2: HeadingLevel.HEADING_2,
  3: HeadingLevel.HEADING_3,
  4: HeadingLevel.HEADING_4,
  5: HeadingLevel.HEADING_5,
  6: HeadingLevel.HEADING_6,
};

const colorToHex = (value) => {
  if (!value) return undefined;
  const hex = String(value).replace("#", "");
  if (/^[0-9a-fA-F]{6}$/.test(hex)) return hex.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return hex
      .split("")
      .map((char) => char + char)
      .join("")
      .toUpperCase();
  }
  return undefined;
};

const docxFontName = (style, extra) => {
  if (style.code || extra.code) return "Courier New";
  const family = style.fontFamily || "";
  if (/courier/i.test(family)) return "Courier New";
  if (/times/i.test(family)) return "Times New Roman";
  if (/georgia/i.test(family)) return "Georgia";
  if (/verdana/i.test(family)) return "Verdana";
  if (/trebuchet/i.test(family)) return "Trebuchet MS";
  if (/arial/i.test(family)) return "Arial";
  return "Calibri";
};

const runsToText = (runs, extra = {}) =>
  (runs || [{ text: "", marks: [] }]).map((run) => {
    const style = getRunStyle(run.marks);
    const fontSize = parseFontSize(style.fontSize, extra.baseSize || 16);
    const highlightFill = colorToHex(style.highlight);

    return new TextRun({
      text: run.text || "",
      bold: extra.bold || style.bold,
      italics: style.italic,
      underline: style.underline ? {} : undefined,
      strike: style.strike,
      color: colorToHex(style.color),
      size: Math.round(fontSize * 1.5),
      font: docxFontName(style, extra),
      ...(highlightFill
        ? { shading: { type: ShadingType.CLEAR, fill: highlightFill } }
        : {}),
    });
  });

const blockToParagraph = (block) => {
  if (block.type === "horizontalRule") {
    return new Paragraph({
      border: {
        bottom: {
          color: "D4D4D4",
          space: 1,
          style: BorderStyle.SINGLE,
          size: 6,
        },
      },
      spacing: { after: 200 },
    });
  }

  if (block.type === "codeBlock") {
    return new Paragraph({
      indent: { left: (block.indent || 0) * 360 },
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: block.text || "",
          font: "Courier New",
          size: 20,
        }),
      ],
    });
  }

  const indent = ((block.indent || 0) + (block.quote ? 1 : 0)) * 360;
  let runs = block.runs || [{ text: "", marks: [] }];

  if (block.list) {
    const marker =
      block.list.kind === "ordered" ? `${block.list.index}. ` : "• ";
    runs = [{ text: marker, marks: [] }, ...runs];
  }

  const options = {
    indent: indent ? { left: indent } : undefined,
    spacing: { after: 160, line: 276 },
    children: runsToText(runs, {
      bold: block.type === "heading",
      baseSize: block.type === "heading" ? 22 - (block.level || 1) * 2 : 16,
    }),
  };

  if (block.type === "heading") {
    options.heading = headingLevels[block.level] || HeadingLevel.HEADING_1;
  }

  return new Paragraph(options);
};

export const exportDocxBuffer = async ({ title, content }) => {
  const blocks = tiptapToBlocks(content);
  const doc = new Document({
    creator: "SyncPad",
    title,
    sections: [
      {
        properties: {},
        children: blocks.length
          ? blocks.map(blockToParagraph)
          : [new Paragraph({ text: "" })],
      },
    ],
  });

  return Packer.toBuffer(doc);
};
