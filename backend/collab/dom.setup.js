import { Window } from "happy-dom";

const window = new Window({ url: "http://localhost:3000" });

const names = [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "Element",
  "Node",
  "DocumentFragment",
  "MutationObserver",
  "DOMParser",
  "Range",
  "Text",
  "Comment",
  "KeyboardEvent",
  "InputEvent",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
];

for (const name of names) {
  if (!(name in window)) continue;
  try {
    globalThis[name] = window[name];
  } catch {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get: () => window[name],
    });
  }
}

globalThis.window = window;
globalThis.document = window.document;
globalThis.getSelection = () => window.document.getSelection();
