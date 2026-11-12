"use client";

/** Shares editor preferences across open editors and tabs, with an in-memory fallback. */

import { editorThemes } from "./editor-themes";

import { useSyncExternalStore } from "react";

export interface EditorPreferences {
  fontSize: number;
  wordWrap: boolean;
  vim: boolean;
  theme: string;
  lineNumbers: boolean;
  relativeLineNumbers: boolean;
  minimap: boolean;
  tabSize: 2 | 4 | 8;
}

export const defaultPreferences: EditorPreferences = {
  fontSize: 13,
  wordWrap: false,
  vim: false,
  theme: "follow-app",
  lineNumbers: true,
  relativeLineNumbers: false,
  minimap: false,
  tabSize: 4,
};

const key = "devplaygrounds.editor-preferences";
let fallback: string | undefined;

function snapshot() {
  if (fallback !== undefined) return fallback;

  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function subscribe(notify: () => void) {
  function changed(event: StorageEvent) {
    if (event.key === key || event.key === null) {
      fallback = undefined;
      notify();
    }
  }

  window.addEventListener("storage", changed);
  window.addEventListener("editor-preferences", notify);

  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener("editor-preferences", notify);
  };
}

export function useEditorPreferences() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  let preferences = defaultPreferences;

  try {
    const parsed: unknown = JSON.parse(raw);

    if (
      parsed &&
      typeof parsed === "object" &&
      "fontSize" in parsed &&
      "wordWrap" in parsed &&
      "vim" in parsed &&
      typeof parsed.fontSize === "number" &&
      Number.isInteger(parsed.fontSize) &&
      parsed.fontSize >= 12 &&
      parsed.fontSize <= 24 &&
      typeof parsed.wordWrap === "boolean" &&
      typeof parsed.vim === "boolean"
    )
      preferences = {
        fontSize: parsed.fontSize,
        wordWrap: parsed.wordWrap,
        vim: parsed.vim,
        theme:
          "theme" in parsed &&
          typeof parsed.theme === "string" &&
          parsed.theme in editorThemes
            ? parsed.theme
            : "follow-app",
        lineNumbers:
          "lineNumbers" in parsed && typeof parsed.lineNumbers === "boolean"
            ? parsed.lineNumbers
            : true,
        relativeLineNumbers:
          "relativeLineNumbers" in parsed &&
          typeof parsed.relativeLineNumbers === "boolean"
            ? parsed.relativeLineNumbers
            : false,
        minimap:
          "minimap" in parsed && typeof parsed.minimap === "boolean"
            ? parsed.minimap
            : false,
        tabSize:
          "tabSize" in parsed && (parsed.tabSize === 2 || parsed.tabSize === 8)
            ? parsed.tabSize
            : 4,
      };
  } catch {
    /* Empty or invalid storage uses defaults. */
  }

  function update(value: EditorPreferences) {
    const serialized = JSON.stringify(value);
    fallback = serialized;

    try {
      localStorage.setItem(key, serialized);

      if (localStorage.getItem(key) === serialized) fallback = undefined;
    } catch {
      /* Keep the current page usable when either storage operation fails. */
    }

    window.dispatchEvent(new Event("editor-preferences"));
  }

  return { preferences, update };
}
