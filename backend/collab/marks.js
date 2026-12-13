import { Mark } from "@tiptap/core";

// Keep backend/collab/marks.js and frontend/src/editor/marks.js identical.
// Both sides must describe the same marks so imported JSON can be seeded into Yjs.

export const TextStyleMark = Mark.create({
  name: "textStyle",
  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (el) => {
          const style = el.style;
          if (!style.color && !style.fontSize && !style.fontFamily) return false;
          return {};
        },
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (el) => el.style.color || null,
        renderHTML: (attrs) => (attrs.color ? { style: `color: ${attrs.color}` } : {}),
      },
      fontSize: {
        default: null,
        parseHTML: (el) => el.style.fontSize || null,
        renderHTML: (attrs) => (attrs.fontSize ? { style: `font-size: ${attrs.fontSize}` } : {}),
      },
      fontFamily: {
        default: null,
        parseHTML: (el) => el.style.fontFamily || null,
        renderHTML: (attrs) =>
          attrs.fontFamily ? { style: `font-family: ${attrs.fontFamily}` } : {},
      },
    };
  },
});

export const HighlightMark = Mark.create({
  name: "highlight",
  parseHTML() {
    return [
      { tag: "mark" },
      {
        style: "background-color",
        getAttrs: (value) => {
          if (!value || value === "transparent" || value === "inherit") return false;
          return { color: value };
        },
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ["mark", HTMLAttributes, 0];
  },
  addAttributes() {
    return {
      color: {
        default: "#fff3a0",
        parseHTML: (el) => el.style.backgroundColor || null,
        renderHTML: (attrs) => ({
          style: `background-color: ${attrs.color || "#fff3a0"}`,
        }),
      },
    };
  },
});

export const OverlineMark = Mark.create({
  name: "overline",
  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (el) => {
          const line = `${el.style.textDecorationLine || ""} ${el.style.textDecoration || ""}`;
          return line.includes("overline") ? {} : false;
        },
      },
    ];
  },
  renderHTML() {
    return ["span", { style: "text-decoration: overline" }, 0];
  },
});
