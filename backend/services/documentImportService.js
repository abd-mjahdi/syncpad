import {
  importDocxBuffer,
  isDocxFile,
  titleFromFilename,
} from "../import/importDocx.js";
import { normalizeTiptapContent } from "../utils/tiptapContent.js";

const MAX_IMPORT_BYTES = 8 * 1024 * 1024;

export const importDocumentFromFile = async ({ file } = {}) => {
  if (!file?.buffer) {
    throw {
      status: 400,
      message: "Choose a Word (.docx) file to import",
    };
  }

  if (file.size > MAX_IMPORT_BYTES || file.buffer.length > MAX_IMPORT_BYTES) {
    throw {
      status: 400,
      message: "Word file must be 8 MB or smaller",
    };
  }

  if (!isDocxFile(file)) {
    throw {
      status: 400,
      message: "Import currently supports Word (.docx) files only",
    };
  }

  const content = normalizeTiptapContent(await importDocxBuffer(file.buffer));

  return {
    content,
    suggestedTitle: titleFromFilename(file.originalname),
  };
};
