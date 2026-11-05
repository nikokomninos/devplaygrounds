"use client";

import { useSyncExternalStore } from "react";

export interface EditorPreferences {
  fontSize: number;
  wordWrap: boolean;
  vim: boolean;
}
export const defaultPreferences: EditorPreferences = {
  fontSize: 13,
  wordWrap: false,
  vim: false,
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
