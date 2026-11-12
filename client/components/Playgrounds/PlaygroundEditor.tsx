"use client";

/** Presents the authoring workspace; mutation safety belongs to the editor hook. */
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import Spinner from "@/components/Common/Spinner";
import { useNavigationGuard } from "@/components/Common/NavigationGuard";
import { fieldError } from "@/lib/playgrounds";
import type { Playground } from "@/lib/playgrounds";
import { usePlaygroundEditor } from "@/lib/use-playground-editor";
import MetadataText from "./MetadataText";
import MarkdownPreview from "./MarkdownPreview";
import MetadataDialog from "./MetadataDialog";
import EditorSettings from "./EditorSettings";
import ExecutionTerminal from "./ExecutionTerminal";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

const CodeEditor = dynamic(() => import("./CodeEditor"), {
  ssr: false,
  loading: () => <Spinner label="Loading code editor" />,
});

interface PlaygroundEditorProps {
  initial: Playground | null;
  accountId: string;
}

// A restored route starts its own editing session rather than reusing saved local state.
export default function PlaygroundEditor(props: PlaygroundEditorProps) {
  const { bfcacheId } = useRouter();

  return <EditorSession key={bfcacheId} {...props} />;
}

function EditorSession({ initial, accountId }: PlaygroundEditorProps) {
  const [metadataOpen, setMetadataOpen] = useState(initial === null);
  const [metadataDirty, setMetadataDirty] = useState(false);
  const editor = usePlaygroundEditor(initial, accountId, metadataOpen);
  const [preview, setPreview] = useState(true);
  const [argumentsOpen, setArgumentsOpen] = useState(false);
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
        void editor.save();
      }
    }

    window.addEventListener("keydown", shortcut);

    return () => window.removeEventListener("keydown", shortcut);
  }, [editor]);

  async function remove() {
    if (await editor.remove(metadataDirty)) {
      setMetadataOpen(false);
      setMetadataDirty(false);
      allowNavigation();
      router.push("/dashboard");
      router.refresh();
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
          {editor.saved?.status === "PUBLISHED" ? (
            <>
              <a
                href={`/playgrounds/${editor.saved.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm underline transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
              >
                View public
              </a>
              <Button
                onClick={() => void editor.changePublication(false)}
                disabled={!editor.canChangePublication}
              >
                Unpublish
              </Button>
            </>
          ) : (
            <Button
              onClick={() => void editor.changePublication(true)}
              disabled={
                !editor.canChangePublication || editor.dirty || metadataDirty
              }
              title={
                editor.dirty ? "Save your changes before publishing" : undefined
              }
            >
              Publish
            </Button>
          )}
          <Button
            variant="constructive"
            onClick={() => void editor.save()}
            disabled={!editor.canSave}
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
                    disabled={!editor.canDelete}
                  >
                    {editor.deleting ? (
                      <Spinner label="Deleting playground" size={5} />
                    ) : (
                      "Delete"
                    )}
                  </Button>
                )}
                {editor.deleteError && (
                  <p role="alert" className="mt-2 text-xs">
                    {editor.deleteError}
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
              disabled={editor.busy || editor.deleting}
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
          aria-label="Source code and arguments"
          className="flex h-[32rem] min-h-0 min-w-0 flex-col overflow-y-auto md:h-auto"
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
          <div className="flex min-h-40 flex-1 flex-col">
            <CodeEditor
              value={editor.values.source}
              onChange={(value) => editor.setField("source", value)}
              onSave={editor.save}
            />
          </div>
          {fieldMessage("source")}
          {!argumentsOpen && fieldMessage("arguments")}
          <ExecutionTerminal
            accountId={accountId}
            source={editor.values.source}
            arguments={editor.argumentText}
            playgroundId={editor.saved?.id}
            disabled={editor.accountChanged}
            argumentsControl={
              <div className="ml-auto flex min-h-8 max-w-[70%] min-w-0 items-center justify-end">
                <AnimatePresence initial={false} mode="wait">
                  {argumentsOpen ? (
                    <motion.div
                      key="expanded"
                      id="command-line-arguments"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.075 }}
                      className="flex min-w-0 items-center overflow-hidden"
                    >
                      <div className="flex min-w-0 items-center gap-2 overflow-x-auto py-1 pr-2">
                        <ul
                          aria-label="Arguments"
                          className="flex shrink-0 items-center gap-2"
                        >
                          {editor.argumentValues.map((value, index) => (
                            <li
                              key={index}
                              className="flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2 text-xs text-secondary-foreground"
                            >
                              <span className="flex min-w-0 items-baseline gap-1.5">
                                <span
                                  aria-hidden="true"
                                  className="shrink-0 text-[10px] text-muted-foreground tabular-nums"
                                >
                                  {index + 1}
                                </span>
                                <span
                                  className="max-w-32 truncate whitespace-pre"
                                  title={value}
                                >
                                  {value || "(empty)"}
                                </span>
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove argument ${index + 1}: ${value || "(empty)"}`}
                                className="inline-flex h-6 w-4 shrink-0 cursor-pointer items-center justify-center p-0 transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                                onClick={() => editor.removeArgument(index)}
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                        <div className="flex shrink-0 items-center gap-2">
                          <Input
                            aria-label="Add argument"
                            aria-describedby="arguments-limit"
                            aria-invalid={Boolean(
                              editor.problem?.errors?.arguments,
                            )}
                            className="w-20 font-mono"
                            value={editor.argumentEntry}
                            onChange={(event) =>
                              editor.setArgumentEntry(event.target.value)
                            }
                            onKeyDown={(event) => {
                              if (
                                event.key === "Enter" &&
                                !event.nativeEvent.isComposing
                              ) {
                                event.preventDefault();
                                editor.addArgument();
                              }
                            }}
                          />
                          <Button
                            aria-label="Add argument"
                            onClick={editor.addArgument}
                          >
                            Add
                          </Button>
                        </div>
                        <p id="arguments-limit" className="sr-only">
                          {editor.argumentBytes.toLocaleString()} / 4,096 bytes
                          · up to 64 arguments
                        </p>
                        {fieldMessage("arguments")}
                      </div>

                      <button
                        type="button"
                        aria-label="Arguments"
                        aria-expanded={argumentsOpen}
                        aria-controls="command-line-arguments"
                        title={`${editor.argumentBytes.toLocaleString()} / 4,096 bytes · up to 64 arguments`}
                        onClick={() => setArgumentsOpen(!argumentsOpen)}
                        className="flex min-h-7 shrink-0 cursor-pointer items-center gap-1 text-xs transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-11"
                      >
                        <span aria-hidden="true">−</span>
                      </button>
                    </motion.div>
                  ) : (
                    <motion.button
                      key="collapsed"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.075 }}
                      type="button"
                      aria-label="Arguments"
                      aria-expanded={argumentsOpen}
                      aria-controls="command-line-arguments"
                      title={`${editor.argumentBytes.toLocaleString()} / 4,096 bytes · up to 64 arguments`}
                      onClick={() => setArgumentsOpen(!argumentsOpen)}
                      className="flex min-h-7 shrink-0 cursor-pointer items-center gap-1 text-xs transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-11"
                    >
                      <span>Arguments</span>
                      <span aria-hidden="true">+</span>
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            }
          />
        </section>
      </div>
    </div>
  );
}
