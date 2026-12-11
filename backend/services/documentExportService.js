import { exportDocxBuffer } from "../export/exportDocx.js";
import { exportPdfBuffer } from "../export/exportPdf.js";
import {
  EXPORT_FORMATS,
  isExportFormat,
  resolveExportSnapshot,
  sanitizeFilename,
} from "../export/tiptapSnapshot.js";

export const exportDocumentFile = async ({
  document,
  format,
  snapshot,
} = {}) => {
  const normalizedFormat = String(format || "").toLowerCase();

  if (!isExportFormat(normalizedFormat)) {
    throw {
      status: 400,
      message: "Export format must be pdf or docx",
    };
  }

  const resolved = resolveExportSnapshot({ document, snapshot });
  const title = resolved.title;
  const content = structuredClone(resolved.content);
  const { extension, mimeType } = EXPORT_FORMATS[normalizedFormat];
  const filename = `${sanitizeFilename(title)}.${extension}`;

  const buffer =
    normalizedFormat === "pdf"
      ? await exportPdfBuffer({ title, content })
      : await exportDocxBuffer({ title, content });

  return {
    filename,
    mimeType,
    buffer,
  };
};
