// Must match backend/collab/editorSchema.js. The editor binds to this fragment.
export const YJS_FRAGMENT = "default";

const CARETS = [
  "#b91c1c",
  "#1d4ed8",
  "#166534",
  "#a16207",
  "#7e22ce",
  "#0f766e",
  "#c2410c",
  "#be185d",
];

export function colorForUser(id) {
  const value = String(id || "user");
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 33 + value.charCodeAt(index)) >>> 0;
  }
  return CARETS[hash % CARETS.length];
}
