"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import Spinner from "@/components/Common/Spinner";
import { useEditorPreferences } from "@/lib/use-editor-preferences";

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
  const [instance, setInstance] =
    useState<monaco.editor.IStandaloneCodeEditor | null>(null);
  const status = useRef<HTMLDivElement>(null);
  const [vimError, setVimError] = useState("");
  const { preferences } = useEditorPreferences();
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  }, [onSave]);

  useEffect(() => {
    if (!instance || !instance.getModel() || !preferences.vim) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    void import("monaco-vim")
      .then(({ initVimMode }) => {
        if (cancelled) return;
        // Capture before Monaco/Vim so these shortcuts cannot be consumed twice.
        const node = instance.getDomNode();
        function shortcut(event: KeyboardEvent) {
          const key = event.key.toLowerCase();
          if (event.ctrlKey && key === "m") {
            event.preventDefault();
            event.stopPropagation();
            instance!.updateOptions({
              tabFocusMode: !instance!.getOption(
                monaco.editor.EditorOption.tabFocusMode,
              ),
            });
          } else if ((event.ctrlKey || event.metaKey) && key === "s") {
            event.preventDefault();
            event.stopPropagation();
            save.current();
          }
        }
        const vim = initVimMode(instance, status.current, undefined, (node) => {
          if (node instanceof Element || node instanceof DocumentFragment) {
            const inputs =
              node instanceof HTMLInputElement
                ? [node]
                : node.querySelectorAll("input");
            for (const input of inputs)
              input.setAttribute("aria-label", "Vim command or search");
          }
          return node;
        });
        node?.addEventListener("keydown", shortcut, true);
        // The adapter's built-in :write command calls the instance save fallback.
        Object.assign(vim, { save: () => save.current() });
        setVimError("");
        dispose = () => {
          vim.dispose();
          node?.removeEventListener("keydown", shortcut, true);
        };
      })
      .catch(() => {
        if (!cancelled)
          setVimError(
            "Vim mode could not load. Toggle it off and on to retry.",
          );
      });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [instance, preferences.vim]);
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
            setInstance(editor);
          }}
          loading={<Spinner label="Loading code editor" />}
          options={{
            ariaLabel: "C++ source code",
            editContext: false,
            automaticLayout: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            fontSize: preferences.fontSize,
            wordWrap: preferences.wordWrap ? "on" : "off",
            tabSize: 4,
          }}
        />
      </div>
      <div
        ref={status}
        aria-label="Vim status"
        className="border-t border-border px-3 text-sm [&_input]:bg-background [&_input]:text-foreground [&_input]:outline-ring [&_span]:text-foreground!"
      />
      {vimError && (
        <p role="alert" className="px-3 text-sm">
          {vimError}
        </p>
      )}
    </div>
  );
}
