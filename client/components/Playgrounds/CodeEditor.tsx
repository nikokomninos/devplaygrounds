"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import Spinner from "@/components/Common/Spinner";

loader.config({ monaco });
self.MonacoEnvironment = {
  getWorker() {
    return new Worker(
      new URL("monaco-editor/editor/editor.worker.js", import.meta.url),
      { type: "module" },
    );
  },
};

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
}

export default function CodeEditor({
  value,
  onChange,
  onSave,
}: CodeEditorProps) {
  const { resolvedTheme } = useTheme();
  const [tabFocus, setTabFocus] = useState(false);
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  }, [onSave]);
  useEffect(() => {
    // next-themes applies the HTML attribute in an effect; read its colors afterward.
    const frame = requestAnimationFrame(() => {
      const colors = getComputedStyle(document.documentElement);
      // CSS optimization can shorten hex values; Monaco's token colors cannot.
      const color = (token: string) =>
        colors
          .getPropertyValue(token)
          .trim()
          .replace(
            /^#([\da-f]{3,4})$/i,
            (_match, hex: string) =>
              "#" + [...hex].map((digit) => digit + digit).join(""),
          );
      monaco.editor.defineTheme("playground", {
        base: resolvedTheme === "dark" ? "vs-dark" : "vs",
        inherit: true,
        rules: [],
        colors: {
          "editor.background": color("--card"),
          "editor.foreground": color("--card-foreground"),
          "editorGutter.background": color("--card"),
          "editorLineNumber.foreground": color("--muted-foreground"),
        },
      });
      monaco.editor.setTheme("playground");
    });
    return () => cancelAnimationFrame(frame);
  }, [resolvedTheme]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1">
        <Editor
          value={value}
          onChange={(next) => onChange(next ?? "")}
          language="cpp"
          height="100%"
          theme="playground"
          onMount={(editor) => {
            editor.addAction({
              id: "playground.save",
              label: "Save playground",
              keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS],
              run: () => save.current(),
            });
            editor.onDidChangeConfiguration((event) => {
              if (event.hasChanged(monaco.editor.EditorOption.tabFocusMode))
                setTabFocus(
                  editor.getOption(monaco.editor.EditorOption.tabFocusMode),
                );
            });
          }}
          loading={<Spinner label="Loading code editor" />}
          options={{
            ariaLabel: "C++ source code",
            editContext: false,
            automaticLayout: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            fontSize: 14,
            tabSize: 4,
            tabFocusMode: tabFocus,
          }}
        />
      </div>
      <label className="flex min-h-9 items-center gap-2 border-t border-border px-3 text-xs">
        <input
          type="checkbox"
          checked={tabFocus}
          onChange={(event) => setTabFocus(event.target.checked)}
        />
        Tab moves focus (Ctrl+M; on macOS, Ctrl+Shift+M)
      </label>
    </div>
  );
}
