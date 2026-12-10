"use client";

/** Connects Monaco to editor preferences, themes, and optional Vim mode. */

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import { motion, useReducedMotion } from "motion/react";
import CodeEditorSkeleton from "./CodeEditorSkeleton";
import { useEditorPreferences } from "@/lib/use-editor-preferences";

loader.config({ monaco });
self.MonacoEnvironment = {
  getWorker(_workerId, label) {
    // JavaScript language services share Monaco’s TypeScript worker.
    if (label === "javascript" || label === "typescript") {
      return new Worker(
        new URL(
          "monaco-editor/language/typescript/ts.worker.js",
          import.meta.url,
        ),
        { type: "module" },
      );
    }

    return new Worker(
      new URL("monaco-editor/editor/editor.worker.js", import.meta.url),
      { type: "module" },
    );
  },
};

/** Defines the app palette before Monaco paints, and again after app theme changes. */
function applyAppTheme(theme: string | undefined) {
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
    base: theme === "dark" ? "vs-dark" : "vs",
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
}

interface CodeEditorProps {
  ariaLabel?: string;
  language?: string;
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
}

export default function CodeEditor({
  language = "cpp",
  ariaLabel,
  value,
  onChange,
  onSave,
}: CodeEditorProps) {
  const { resolvedTheme } = useTheme();
  const reduceMotion = useReducedMotion();
  const [instance, setInstance] =
    useState<monaco.editor.IStandaloneCodeEditor | null>(null);

  const status = useRef<HTMLDivElement>(null);
  const [activeTheme, setActiveTheme] = useState("playground");
  const [themeError, setThemeError] = useState("");
  const [themeRetry, setThemeRetry] = useState(0);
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
    instance?.getModel()?.updateOptions({
      tabSize: preferences.tabSize,
      indentSize: preferences.tabSize,
      insertSpaces: true,
    });
  }, [instance, preferences.tabSize]);

  useEffect(() => {
    if (preferences.theme === "follow-app") return;

    let cancelled = false;
    const builtins = ["vs", "vs-dark", "hc-light", "hc-black"];

    if (builtins.includes(preferences.theme)) {
      const frame = requestAnimationFrame(() => {
        monaco.editor.setTheme(preferences.theme);
        setActiveTheme(preferences.theme);
        setThemeError("");
      });

      return () => cancelAnimationFrame(frame);
    }

    void import("@/lib/load-editor-theme")
      .then((module) => module.loadEditorTheme(preferences.theme, monaco))
      .then((theme) => {
        if (!cancelled) {
          monaco.editor.setTheme(theme);
          setActiveTheme(theme);
          setThemeError("");
        }
      })
      .catch(() => {
        if (!cancelled)
          setThemeError(
            "Theme could not load. Your current theme is retained.",
          );
      });

    return () => {
      cancelled = true;
    };
  }, [preferences.theme, themeRetry]);

  useEffect(() => {
    if (preferences.theme !== "follow-app") return;

    // next-themes applies the HTML attribute in an effect; read its colors afterward.
    const frame = requestAnimationFrame(() => {
      applyAppTheme(resolvedTheme);
      setActiveTheme("playground");
      setThemeError("");
    });

    return () => cancelAnimationFrame(frame);
  }, [resolvedTheme, preferences.theme]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-0 flex-1">
        {!instance && <CodeEditorSkeleton />}
        <motion.div
          aria-hidden={!instance}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: instance ? 1 : 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.15 }}
        >
          <Editor
            value={value}
            onChange={(next) => onChange(next ?? "")}
            language={language}
            height="100%"
            theme={activeTheme}
            beforeMount={() => {
              // Monaco creates the editor before applying its theme prop.
              applyAppTheme(resolvedTheme);
              monaco.editor.setTheme(activeTheme);
            }}
            onMount={(editor) => {
              editor.addAction({
                id: "playground.save",
                label: "Save playground",
                keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS],
                run: () => save.current(),
              });

              setInstance(editor);
            }}
            loading={null}
            options={{
              ariaLabel:
                ariaLabel ??
                `${language === "cpp" ? "C++" : language} source code`,
              editContext: false,
              automaticLayout: true,
              minimap: { enabled: preferences.minimap },
              scrollBeyondLastLine: false,
              fontSize: preferences.fontSize,
              wordWrap: preferences.wordWrap ? "on" : "off",
              tabSize: preferences.tabSize,
              detectIndentation: false,
              lineNumbers: preferences.lineNumbers
                ? preferences.relativeLineNumbers
                  ? "relative"
                  : "on"
                : "off",
            }}
          />
        </motion.div>
      </div>
      <div
        ref={status}
        aria-label="Vim status"
        className="border-t border-border bg-documentation px-3 text-sm text-documentation-foreground [&_input]:bg-documentation [&_input]:text-foreground [&_input]:outline-ring [&_span]:text-foreground!"
      />
      {themeError && (
        <div role="alert" className="px-3 text-xs">
          {themeError}
          <button
            type="button"
            className="ml-2 cursor-pointer underline transition-opacity duration-150 hover:opacity-85 motion-reduce:transition-none"
            onClick={() => setThemeRetry((value) => value + 1)}
          >
            Retry theme
          </button>
        </div>
      )}
      {vimError && (
        <p role="alert" className="px-3 text-sm">
          {vimError}
        </p>
      )}
    </div>
  );
}
