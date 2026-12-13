import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { HighlightMark, OverlineMark, TextStyleMark } from "./marks.js";

// Collaboration's default Y.XmlFragment name. Snapshots and seeds must use this
// same field or the editor will bind to an empty fragment.
export const YJS_FRAGMENT = "default";

let schema;

export function getEditorSchema() {
  if (!schema) {
    schema = getSchema([
      StarterKit.configure({ undoRedo: false }),
      TextStyleMark,
      HighlightMark,
      OverlineMark,
    ]);
  }
  return schema;
}
