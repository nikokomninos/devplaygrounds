"use client";
import MetadataText from "./MetadataText";
import { useConfirmation } from "@/components/Common/use-confirmation";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Button from "@/components/Common/Button";
import Textarea from "@/components/Common/Textarea";
import Spinner from "@/components/Common/Spinner";
import { useNavigationGuard } from "@/components/Common/NavigationGuard";
import { deletePlayground } from "@/lib/playground-api";
import { fieldError } from "@/lib/playgrounds";
import type { Playground } from "@/lib/playgrounds";
import { usePlaygroundEditor } from "@/lib/use-playground-editor";
import MarkdownPreview from "./MarkdownPreview";
import MetadataDialog from "./MetadataDialog";
import EditorSettings from "./EditorSettings";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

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
  const { confirm, confirmation } = useConfirmation();
  const [metadataOpen, setMetadataOpen] = useState(initial === null);
  const [metadataDirty, setMetadataDirty] = useState(false);
  const editor = usePlaygroundEditor(initial, accountId, metadataOpen);
  const [preview, setPreview] = useState(false);
  const [stdinOpen, setStdinOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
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
    setDirty(editor.dirty || metadataDirty);
    return () => setDirty(false);
  }, [editor.dirty, metadataDirty, setDirty]);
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
      !(await confirm(
        `Permanently delete this playground?${editor.dirty || metadataDirty ? " Unsaved edits will also be discarded." : ""}${editor.saved.status === "PUBLISHED" ? " Its public link will stop working." : ""}`,
      ))
    )
      return;
    setDeleteError(null);
    setDeleting(true);
    const currentActivity = activity.current;
    const result = await deletePlayground(
      editor.saved.id,
      editor.saved.version,
    );
    if (currentActivity !== activity.current) return;
    setDeleting(false);
    if (result.ok) {
      setMetadataOpen(false);
      setMetadataDirty(false);
      allowNavigation();
      router.push("/dashboard");
      router.refresh();
    } else {
      setDeleteError(result.problem.detail);
      editor.setProblem(result.problem);
    }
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
    <div className="flex w-full flex-col gap-4 px-4 py-4 md:h-[calc(100dvh-3rem)] md:min-h-0 md:px-8">
      {confirmation}
      {editor.confirmation}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-medium">
            <MetadataText
              value={
                editor.values.title ||
                (editor.saved ? "Edit playground" : "New playground")
              }
            />
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span
            role="status"
            aria-live="polite"
            className={`mr-1 text-xs ${editor.busy ? "" : editor.dirty ? "text-[color-mix(in_srgb,var(--destructive)_75%,var(--foreground))]" : "text-[color-mix(in_srgb,var(--constructive)_75%,var(--foreground))]"}`}
          >
            {editor.busy
              ? "Saving changes"
              : editor.dirty
                ? "Unsaved changes"
                : "Saved"}
          </span>
          <Button onClick={() => setMetadataOpen(true)}>Settings</Button>
          <Button
            variant="constructive"
            onClick={() => void editor.save()}
            disabled={
              editor.busy ||
              deleting ||
              metadataOpen ||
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
      <AnimatePresence>
        {metadataOpen && (
          <MetadataDialog
            deleteAction={
              <>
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
                {deleteError && (
                  <p role="alert" className="mt-2 text-xs">
                    {deleteError}
                  </p>
                )}
              </>
            }
            initial={editor.values}
            onApply={(metadata) => {
              editor.applyMetadata(metadata);
              setMetadataDirty(false);
              setMetadataOpen(false);
            }}
            onClose={() => {
              setMetadataDirty(false);
              setMetadataOpen(false);
            }}
            onDirtyChange={setMetadataDirty}
          />
        )}
      </AnimatePresence>
      {(editor.problem || editor.accountChanged) && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card px-4 py-3 text-sm text-card-foreground"
        >
          <div>
            <p>
              {editor.accountChanged
                ? "Return to the original account before saving. Your edits are still here."
                : editor.problem?.detail}
            </p>
            {(["title", "description", "tags"] as const).map((field) => (
              <div key={field}>{fieldMessage(field)}</div>
            ))}
          </div>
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
        <Tabs
          value={preview ? "preview" : "write"}
          onValueChange={(value) => setPreview(value === "preview")}
          asChild
        >
          <section
            aria-label="Documentation"
            className="flex min-h-0 min-w-0 flex-col border-b border-border md:border-r md:border-b-0"
          >
            <div className="flex min-h-9 items-center justify-between border-b border-border px-3 pointer-coarse:min-h-11">
              <span className="text-sm">Documentation</span>
              <TabsList aria-label="Documentation mode">
                <TabsTrigger value="write">Write</TabsTrigger>
                <TabsTrigger value="preview">Preview</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent
              value={preview ? "preview" : "write"}
              className="mt-0 flex min-h-[24rem] flex-1 flex-col bg-background text-foreground md:min-h-0"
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
            </TabsContent>
          </section>
        </Tabs>
        <section
          aria-label="Source code and input"
          className="flex h-[32rem] min-h-0 min-w-0 flex-col md:h-auto"
        >
          <div className="flex min-h-9 items-center justify-between gap-2 border-b border-border px-3 text-xs pointer-coarse:min-h-11">
            <span>main.cpp · C++23</span>
            <div className="flex items-center gap-2">
              <span className="whitespace-nowrap">
                {new TextEncoder()
                  .encode(editor.values.source)
                  .length.toLocaleString()}{" "}
                / 65,536 bytes
              </span>
              <EditorSettings />
            </div>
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
              className="flex min-h-8 w-full cursor-pointer items-center justify-between px-4 text-sm transition-opacity duration-150 hover:opacity-85 focus-visible:underline motion-reduce:transition-none pointer-coarse:min-h-11"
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
