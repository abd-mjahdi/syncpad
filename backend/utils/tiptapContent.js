export const EMPTY_TIPTAP_DOC = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export const isTiptapDoc = (value) =>
  Boolean(
    value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      value.type === "doc" &&
      (value.content === undefined || Array.isArray(value.content))
  );

export const normalizeTiptapContent = (content) => {
  if (content === null || content === "") {
    return EMPTY_TIPTAP_DOC;
  }

  if (!isTiptapDoc(content)) {
    throw {
      status: 400,
      message: "Document content must be TipTap JSON",
    };
  }

  return content;
};
