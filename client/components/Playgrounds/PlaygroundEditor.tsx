"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Button from "@/components/Common/Button";
import Input from "@/components/Common/Input";
import Textarea from "@/components/Common/Textarea";
import LinkButton from "@/components/Common/LinkButton";
import Spinner from "@/components/Common/Spinner";
import { useNavigationGuard } from "@/components/Common/NavigationGuard";
import { deletePlayground } from "@/lib/playground-api";
import { fieldError } from "@/lib/playgrounds";
import type { Playground } from "@/lib/playgrounds";
import { usePlaygroundEditor } from "@/lib/use-playground-editor";
import MarkdownPreview from "./MarkdownPreview";

const CodeEditor = dynamic(() => import("./CodeEditor"), {
  ssr: false,
  loading: () => <Spinner label="Loading code editor" />,
});

interface PlaygroundEditorProps {
  initial: Playground | null;
  accountId: string;
}

export default function PlaygroundEditor(props: PlaygroundEditorProps) {
  const { bfcacheId } = useRouter();
  return <EditorSession key={bfcacheId} {...props} />;
}

function EditorSession({ initial, accountId }: PlaygroundEditorProps) {
  const editor = usePlaygroundEditor(initial, accountId);
  const [preview, setPreview] = useState(false);
  const [stdinOpen, setStdinOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const activity = useRef(0);
  useLayoutEffect(
    () => () => {
      activity.current += 1;
      setDeleting(false);
    },
    [],
  );
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { setDirty, allowNavigation } = useNavigationGuard();
  useEffect(() => {
    setDirty(editor.dirty);
    return () => setDirty(false);
  }, [editor.dirty, setDirty]);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (editor.dirty && !deleting) void editor.save();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [editor, deleting]);

  async function remove() {
    if (
      !editor.saved ||
      editor.busy ||
      deleting ||
      editor.accountChanged ||
      editor.conflicted
    )
      return;
    if (
      !window.confirm(
        `Permanently delete this playground?${editor.dirty ? " Unsaved edits will also be discarded." : ""}${editor.saved.status === "PUBLISHED" ? " Its public link will stop working." : ""}`,
      )
    )
      return;
    setDeleting(true);
    const currentActivity = activity.current;
    const result = await deletePlayground(
      editor.saved.id,
      editor.saved.version,
    );
    if (currentActivity !== activity.current) return;
    setDeleting(false);
    if (result.ok) {
      allowNavigation();
      router.push("/dashboard");
      router.refresh();
    } else editor.setProblem(result.problem);
  }
  const fieldMessage = (field: string) => {
    const message = fieldError(editor.problem?.errors, field);
    return message ? (
      <p id={`${field}-error`} className="mt-1 text-sm">
        {message}
      </p>
    ) : null;
  };
  const signIn =
    editor.problem?.status === 401 ||
    editor.problem?.code === "account_changed" ||
    editor.accountChanged;

  return (
    <div className="flex w-full flex-col gap-4 px-4 py-4 md:h-[calc(100dvh-5rem)] md:min-h-0 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <LinkButton href="/dashboard">Dashboard</LinkButton>
          <h1 className="text-lg font-medium">
            {editor.saved ? "Edit playground" : "New playground"}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" aria-live="polite" className="text-sm">
            {editor.busy
              ? "Saving changes"
              : editor.dirty
                ? "Unsaved changes"
                : "Saved"}
          </span>
          {editor.saved && (
            <Button
              variant="destructive"
              onClick={remove}
              disabled={
                editor.busy ||
                deleting ||
                editor.accountChanged ||
                editor.conflicted
              }
            >
              {deleting ? (
                <Spinner label="Deleting playground" size={5} />
              ) : (
                "Delete"
              )}
            </Button>
          )}
          <Button
            onClick={() => void editor.save()}
            disabled={
              editor.busy ||
              deleting ||
              !editor.dirty ||
              !editor.isLoaded ||
              editor.accountChanged ||
              editor.conflicted
            }
            aria-label={editor.busy ? "Saving playground" : "Save"}
          >
            {editor.busy ? (
              <Spinner label="Saving playground" size={5} />
            ) : (
              "Save"
            )}
          </Button>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
        <div>
          <label htmlFor="playground-title" className="mb-1 block text-sm">
            Title
          </label>
          <Input
            id="playground-title"
            className="w-full"
            value={editor.values.title}
            maxLength={120}
            onChange={(event) => editor.setField("title", event.target.value)}
            aria-invalid={Boolean(fieldError(editor.problem?.errors, "title"))}
            aria-describedby={
              fieldError(editor.problem?.errors, "title")
                ? "title-error"
                : undefined
            }
          />
          {fieldMessage("title")}
        </div>
        <div>
          <label
            htmlFor="playground-description"
            className="mb-1 block text-sm"
          >
            Description
          </label>
          <Input
            id="playground-description"
            className="w-full"
            value={editor.values.description}
            maxLength={500}
            onChange={(event) =>
              editor.setField("description", event.target.value)
            }
          />
          {fieldMessage("description")}
        </div>
        <div>
          <label htmlFor="playground-tags" className="mb-1 block text-sm">
            Tags
          </label>
          <Input
            id="playground-tags"
            className="w-full"
            value={editor.tagsText}
            onChange={(event) => editor.setTags(event.target.value)}
            aria-describedby="tags-help"
          />
          {fieldMessage("tags")}
          <p id="tags-help" className="mt-1 text-xs">
            Up to 5 tags, separated by commas; spaces become underscores.
          </p>
        </div>
        <div>
          <label htmlFor="playground-language" className="mb-1 block text-sm">
            Language
          </label>
          <select
            id="playground-language"
            disabled
            value="cpp"
            className="min-h-11 rounded-md border border-input bg-background px-3 text-foreground"
          >
            <option value="cpp">C++23</option>
          </select>
        </div>
      </div>
      {(editor.problem || editor.accountChanged) && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card px-4 py-3 text-sm text-card-foreground"
        >
          <p>
            {editor.accountChanged
              ? "Return to the original account before saving. Your edits are still here."
              : editor.problem?.detail}
          </p>
          {signIn && (
            <a
              href="/sign-in"
              target="_blank"
              rel="noopener noreferrer"
              className="underline transition-opacity duration-150 hover:opacity-85 motion-reduce:transition-none"
            >
              Sign in in another tab
            </a>
          )}
          {editor.conflicted && (
            <Button
              onClick={() => void editor.reload()}
              disabled={editor.busy || deleting}
            >
              Reload saved version
            </Button>
          )}
        </div>
      )}
      <div
        className="grid min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-card text-card-foreground md:grid-cols-2"
        data-testid="playground-workspace"
      >
        <section
          aria-label="Documentation"
          className="flex min-h-0 min-w-0 flex-col border-b border-border md:border-r md:border-b-0"
        >
          <div className="flex min-h-11 items-center justify-between border-b border-border px-3">
            <span className="text-sm">Documentation</span>
            <div
              role="tablist"
              aria-label="Documentation mode"
              className="flex gap-1"
              onKeyDown={(event) => {
                if (
                  !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                    event.key,
                  )
                )
                  return;
                event.preventDefault();
                const next =
                  event.key === "Home"
                    ? false
                    : event.key === "End"
                      ? true
                      : !preview;
                setPreview(next);
                event.currentTarget
                  .querySelectorAll<HTMLButtonElement>("button")
                  [next ? 1 : 0]?.focus();
              }}
            >
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  id={value ? "preview-tab" : "write-tab"}
                  type="button"
                  role="tab"
                  tabIndex={preview === value ? 0 : -1}
                  aria-selected={preview === value}
                  aria-controls="documentation-panel"
                  onClick={() => setPreview(value)}
                  className={`min-h-9 cursor-pointer rounded-sm px-3 text-sm transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none ${preview === value ? "bg-accent text-accent-foreground" : ""}`}
                >
                  {value ? "Preview" : "Write"}
                </button>
              ))}
            </div>
          </div>
          <div
            id="documentation-panel"
            role="tabpanel"
            aria-labelledby={preview ? "preview-tab" : "write-tab"}
            className="flex min-h-[24rem] flex-1 flex-col md:min-h-0"
          >
            <AnimatePresence initial={false} mode="wait">
              <motion.div
                key={preview ? "preview" : "write"}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.1 }}
                className="flex min-h-0 flex-1 flex-col"
              >
                {preview ? (
                  <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    <MarkdownPreview value={editor.values.markdown} />
                  </div>
                ) : (
                  <Textarea
                    aria-label="Markdown documentation"
                    className="min-h-[24rem] w-full flex-1 resize-none! rounded-none! border-0 font-mono text-sm md:min-h-0"
                    maxLength={50_000}
                    value={editor.values.markdown}
                    onChange={(event) =>
                      editor.setField("markdown", event.target.value)
                    }
                  />
                )}
              </motion.div>
            </AnimatePresence>
            {fieldMessage("markdown")}
          </div>
        </section>
        <section
          aria-label="Source code and input"
          className="flex h-[32rem] min-h-0 min-w-0 flex-col md:h-auto"
        >
          <div className="flex min-h-11 items-center justify-between border-b border-border px-4 text-sm">
            <span>main.cpp</span>
            <span>
              {new TextEncoder()
                .encode(editor.values.source)
                .length.toLocaleString()}{" "}
              / 65,536 bytes
            </span>
          </div>
          <CodeEditor
            value={editor.values.source}
            onChange={(value) => editor.setField("source", value)}
            onSave={() => {
              if (editor.dirty && !deleting) void editor.save();
            }}
          />
          {fieldMessage("source")}
          <div className="border-t border-border">
            <button
              type="button"
              aria-expanded={stdinOpen}
              aria-controls="standard-input"
              onClick={() => setStdinOpen(!stdinOpen)}
              className="flex min-h-11 w-full cursor-pointer items-center justify-between px-4 text-sm transition-opacity duration-150 hover:opacity-85 focus-visible:underline motion-reduce:transition-none"
            >
              <span>Standard input</span>
              <span aria-hidden="true">{stdinOpen ? "−" : "+"}</span>
            </button>
            {!stdinOpen && fieldMessage("stdin")}
            <AnimatePresence initial={false}>
              {stdinOpen && (
                <motion.div
                  id="standard-input"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.1 }}
                  className="px-3 pb-3"
                >
                  <Textarea
                    aria-label="Standard input"
                    rows={3}
                    className="max-h-40 w-full resize-none! font-mono text-sm"
                    value={editor.values.stdin}
                    onChange={(event) =>
                      editor.setField("stdin", event.target.value)
                    }
                  />
                  <p className="mt-1 text-xs">
                    {new TextEncoder()
                      .encode(editor.values.stdin)
                      .length.toLocaleString()}{" "}
                    / 16,384 bytes
                  </p>
                  {fieldMessage("stdin")}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
      </div>
    </div>
  );
}
