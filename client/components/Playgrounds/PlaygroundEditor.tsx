"use client";

import { useLanguage } from "@/lib/languages";

/** Presents the authoring workspace; mutation safety belongs to the editor hook. */
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import CodeEditorSkeleton from "./CodeEditorSkeleton";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import ArgumentControls from "./ArgumentControls";
import LinkButton from "@/components/Common/LinkButton";
import Dialog from "@/components/Common/Dialog";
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
  loading: () => <CodeEditorSkeleton />,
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
  const [publishOpen, setPublishOpen] = useState(false);
  const [metadataOpen, setMetadataOpen] = useState(initial === null);
  const [metadataDirty, setMetadataDirty] = useState(false);
  const editor = usePlaygroundEditor(initial, accountId, metadataOpen);
  const language = useLanguage(editor.values.language);
  const [argumentsOpen, setArgumentsOpen] = useState(false);
  const [argumentFailure, setArgumentFailure] = useState<{
    text: string;
    message: string;
  } | null>(null);
  const argumentRunError =
    argumentFailure?.text === editor.argumentText
      ? argumentFailure.message
      : "";
  const [preview, setPreview] = useState(true);
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { setDirty, allowNavigation } = useNavigationGuard();
  useEffect(() => {
    setDirty(editor.dirty || metadataDirty);

    return () => setDirty(false);
  }, [editor.dirty, metadataDirty, setDirty]);

  const [problemOpen, setProblemOpen] = useState(editor.accountChanged);
  const [lastAccountChanged, setLastAccountChanged] = useState(
    editor.accountChanged,
  );
  const [argumentProblem, setArgumentProblem] = useState(editor.problem);

  if (editor.accountChanged !== lastAccountChanged) {
    setLastAccountChanged(editor.accountChanged);
    setProblemOpen(editor.accountChanged);
  }

  if (editor.problem !== argumentProblem) {
    setArgumentProblem(editor.problem);
    setProblemOpen(
      Boolean(
        !metadataOpen &&
        editor.problem &&
        editor.problem.code !== "validation_error",
      ),
    );

    if (editor.problem?.errors?.arguments) setArgumentsOpen(true);
  }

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

  const saveLabel = editor.saved?.status === "PUBLISHED" ? "Update" : "Save";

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
          {editor.conflicted && !problemOpen && (
            <Button
              onClick={() => void editor.reload()}
              disabled={editor.busy || editor.deleting}
            >
              Reload saved version
            </Button>
          )}
          <Button onClick={() => setMetadataOpen(true)}>Settings</Button>
          {editor.saved?.status === "PUBLISHED" ? (
            <>
              <LinkButton
                variant="default"
                href={`/playgrounds/${editor.saved.id}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                View Public
              </LinkButton>
              <Button
                onClick={() => void editor.changePublication(false)}
                disabled={!editor.canChangePublication}
              >
                Unpublish
              </Button>
            </>
          ) : (
            <AlertDialog open={publishOpen} onOpenChange={setPublishOpen}>
              <AlertDialogTrigger asChild>
                <Button
                  onClick={(event) => {
                    if (!editor.validatePublication()) event.preventDefault();
                  }}
                  disabled={
                    !editor.canChangePublication ||
                    editor.dirty ||
                    metadataDirty
                  }
                  title={
                    editor.dirty
                      ? "Save your changes before publishing"
                      : undefined
                  }
                >
                  Publish
                </Button>
              </AlertDialogTrigger>
              <AnimatePresence>
                {publishOpen && (
                  <AlertDialogContent>
                    <AlertDialogTitle>Publish playground?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Anyone can view this playground and run their own edits.
                      Future saves will immediately update the public
                      playground.
                    </AlertDialogDescription>
                    <AlertDialogFooter>
                      <AlertDialogCancel variant="destructive">
                        Cancel
                      </AlertDialogCancel>
                      <AlertDialogAction
                        variant="constructive"
                        disabled={
                          !editor.canChangePublication ||
                          editor.dirty ||
                          metadataDirty
                        }
                        onClick={() => void editor.changePublication(true)}
                      >
                        Publish playground
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                )}
              </AnimatePresence>
            </AlertDialog>
          )}
          <Button
            variant="constructive"
            onClick={() => void editor.save()}
            disabled={!editor.canSave}
            aria-label={editor.busy ? "Saving playground" : saveLabel}
          >
            {editor.busy ? (
              <Spinner label="Saving playground" size={5} />
            ) : (
              saveLabel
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
            requireLanguage
            languageLocked={Boolean(editor.saved)}
            languageChangeBlocked={editor.languageChangeBlocked}
            onApply={async (metadata) => {
              if (!(await editor.applyMetadata(metadata))) return;
              setMetadataDirty(false);
              setMetadataOpen(false);
            }}
            onClose={() => {
              if (!editor.initialized) {
                allowNavigation();
                router.replace("/dashboard");
              }
              setMetadataDirty(false);
              setMetadataOpen(false);
            }}
            onDirtyChange={setMetadataDirty}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {problemOpen &&
          !editor.confirming &&
          !metadataOpen &&
          (editor.problem || editor.accountChanged) && (
            <Dialog
              title={
                signIn
                  ? "Sign-in required"
                  : editor.problem?.code === "version_conflict"
                    ? "Save conflict"
                    : editor.problemTitle
              }
              onDismiss={() => setProblemOpen(false)}
            >
              <p role="alert" className="text-sm">
                {editor.accountChanged
                  ? "Return to the original account before saving. Your edits are still here."
                  : editor.problem?.detail}
              </p>
              <div className="flex flex-wrap justify-end gap-3">
                {signIn && (
                  <LinkButton
                    href="/sign-in"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Sign in in another tab
                  </LinkButton>
                )}
                <Button onClick={() => setProblemOpen(false)}>Close</Button>
                {editor.conflicted && (
                  <Button
                    onClick={() => {
                      setProblemOpen(false);
                      void editor.reload();
                    }}
                    disabled={editor.busy || editor.deleting}
                  >
                    Reload saved version
                  </Button>
                )}
              </div>
            </Dialog>
          )}
      </AnimatePresence>
      {editor.problem?.code === "validation_error" && (
        <div role="alert" className="text-sm">
          <p>{editor.problem.detail}</p>
          {(["title", "description", "tags"] as const).map((field) => (
            <div key={field}>{fieldMessage(field)}</div>
          ))}
        </div>
      )}
      <div
        className="grid min-h-0 flex-1 gap-2 text-card-foreground md:grid-cols-2 md:gap-0 md:overflow-hidden md:rounded-md md:border md:border-border md:bg-card"
        data-testid="playground-workspace"
      >
        <Tabs
          value={preview ? "preview" : "write"}
          onValueChange={(value) => setPreview(value === "preview")}
          asChild
        >
          <section
            aria-label="Documentation"
            className="flex h-[clamp(16rem,50svh,24rem)] min-h-0 min-w-0 flex-col overflow-hidden rounded-md border border-border bg-card md:h-auto md:overflow-visible md:rounded-none md:border-0 md:border-r"
          >
            <div className="flex min-h-9 items-center justify-between border-b border-border px-3">
              <span className="text-sm">Documentation</span>
              <TabsList aria-label="Documentation mode">
                <TabsTrigger value="write">Write</TabsTrigger>
                <TabsTrigger value="preview">Preview</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent
              value={preview ? "preview" : "write"}
              className="mt-0 flex min-h-0 flex-1 flex-col bg-background text-foreground"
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
                    <div className="min-h-0 flex-1 overflow-y-auto bg-documentation p-5 text-documentation-foreground">
                      <MarkdownPreview value={editor.values.markdown} />
                    </div>
                  ) : (
                    <Textarea
                      aria-label="Markdown documentation"
                      className="min-h-0 w-full flex-1 resize-none! rounded-none! border-0 font-mono text-sm focus-visible:ring-0"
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
          className="flex h-[clamp(24rem,70svh,32rem)] min-h-0 min-w-0 flex-col overflow-y-auto rounded-md border border-border bg-card md:h-auto md:rounded-none md:border-0"
        >
          <div className="flex min-h-9 items-center justify-between gap-2 border-b border-border px-3 text-xs">
            <span>
              {editor.initialized
                ? `${language.filename} · ${language.label}`
                : "Choose a language in settings"}
            </span>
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
              ariaLabel={`${language.name || "Program"} source code`}
              language={language.editor_language}
              value={editor.values.source}
              onChange={(value) => editor.setField("source", value)}
              onSave={editor.save}
            />
          </div>
          {fieldMessage("source")}
          <ExecutionTerminal
            language={language.key}
            accountId={accountId}
            source={editor.values.source}
            arguments={editor.argumentText}
            onArgumentsError={(message) => {
              setArgumentFailure({ text: editor.argumentText, message });
              setArgumentsOpen(true);
            }}
            playgroundId={editor.saved?.id}
            disabled={
              editor.accountChanged ||
              !editor.initialized ||
              !language.execution_available
            }
            argumentsControl={
              <ArgumentControls
                open={argumentsOpen}
                onOpenChange={setArgumentsOpen}
                values={editor.argumentValues}
                entry={editor.argumentEntry}
                bytes={editor.argumentBytes}
                onEntryChange={(value) => {
                  setArgumentFailure(null);
                  editor.setArgumentEntry(value);
                }}
                onAdd={editor.addArgument}
                onRemove={editor.removeArgument}
                invalid={Boolean(
                  argumentRunError || editor.problem?.errors?.arguments,
                )}
                error={
                  argumentRunError ? (
                    <p role="alert" className="text-xs">
                      {argumentRunError}
                    </p>
                  ) : (
                    fieldMessage("arguments")
                  )
                }
              />
            }
          />
        </section>
      </div>
    </div>
  );
}
