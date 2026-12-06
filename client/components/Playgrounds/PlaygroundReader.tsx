"use client";

import { useLanguage } from "@/lib/languages";

/** Keeps reader experiments separate from the author's saved example. */
import { AnimatePresence } from "motion/react";
import Dialog from "@/components/Common/Dialog";
import { useId, useLayoutEffect, useRef, useState } from "react";
import {
  Dialog as DialogRoot,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import LinkButton from "@/components/Common/LinkButton";
import Spinner from "@/components/Common/Spinner";
import { Button } from "@/components/ui/button";
import ArgumentControls from "./ArgumentControls";
import { formatArguments, parseArguments } from "@/lib/arguments";
import type { PublicPlayground } from "@/lib/playgrounds";
import MetadataText from "./MetadataText";
import MarkdownPreview from "./MarkdownPreview";
import EditorSettings from "./EditorSettings";
import ExecutionTerminal from "./ExecutionTerminal";

const CodeEditor = dynamic(() => import("./CodeEditor"), {
  ssr: false,
  loading: () => <Spinner label="Loading code editor" />,
});

interface PlaygroundReaderProps {
  playground: PublicPlayground;
  isAuthor: boolean;
}

export default function PlaygroundReader(props: PlaygroundReaderProps) {
  const { bfcacheId } = useRouter();

  return <ReaderSession key={bfcacheId} {...props} />;
}

function ReaderSession({ playground, isAuthor }: PlaygroundReaderProps) {
  const language = useLanguage(playground.language);
  const [source, setSource] = useState(playground.source);
  const [args, setArgs] = useState(playground.arguments);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [descriptionClamped, setDescriptionClamped] = useState(false);
  const descriptionPreview = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = descriptionPreview.current;

    if (!element) return;

    const measure = () =>
      setDescriptionClamped(element.scrollHeight > element.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);

    return () => observer.disconnect();
  }, [playground.description]);
  const [argumentEntry, setArgumentEntry] = useState("");
  const [argumentsOpen, setArgumentsOpen] = useState(false);
  const [argumentError, setArgumentError] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const resetButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const sourceEditor = useRef<HTMLDivElement>(null);
  const resetConfirmed = useRef(false);
  const resetDescriptionId = useId();
  const argumentValues = parseArguments(args);
  const canReset =
    source !== playground.source ||
    argumentEntry !== "" ||
    JSON.stringify(argumentValues) !==
      JSON.stringify(parseArguments(playground.arguments));
  const argumentText =
    argumentEntry !== ""
      ? formatArguments([...argumentValues, argumentEntry])
      : args;

  function addArgument() {
    const next = formatArguments([...argumentValues, argumentEntry]);

    try {
      parseArguments(next);
      setArgs(next);
      setArgumentEntry("");
      setArgumentError("");
    } catch (error) {
      setArgumentsOpen(true);
      setArgumentError(
        error instanceof Error ? error.message : "Invalid arguments.",
      );
    }
  }

  const { userId } = useAuth();

  return (
    <div className="flex w-full flex-col gap-4 px-4 py-4 md:h-[calc(100dvh-3rem)] md:min-h-0 md:px-8">
      <header className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2 md:flex-row md:items-center md:gap-3">
          <h1 className="w-full min-w-0 text-lg font-medium wrap-anywhere md:w-auto md:max-w-[30%] md:shrink-0 md:truncate md:wrap-normal">
            <MetadataText value={playground.title} />
          </h1>
          <span
            aria-hidden="true"
            className="hidden shrink-0 text-muted-foreground md:inline"
          >
            ·
          </span>
          <p className="min-w-0 text-sm wrap-anywhere text-muted-foreground md:max-w-[25%] md:shrink-0 md:truncate md:wrap-normal">
            <Link
              href={`/users/${encodeURIComponent(playground.author.username)}`}
              className="text-muted-foreground transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
            >
              {playground.author.display_name || playground.author.username}
            </Link>
          </p>
          <span
            aria-hidden="true"
            className="hidden shrink-0 text-muted-foreground md:inline"
          >
            ·
          </span>
          <button
            type="button"
            onClick={() => setDescriptionOpen(true)}
            aria-label="Read full description"
            className="min-w-0 cursor-pointer text-left text-sm text-muted-foreground transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none md:truncate"
          >
            <span
              ref={descriptionPreview}
              className="line-clamp-2 wrap-anywhere md:line-clamp-none md:truncate md:wrap-normal"
            >
              <MetadataText value={playground.description} />
            </span>
            {descriptionClamped && (
              <span className="mt-1 block underline md:hidden">Read more</span>
            )}
          </button>
          {playground.tags.length > 0 && (
            <>
              <span
                aria-hidden="true"
                className="hidden shrink-0 text-muted-foreground md:inline"
              >
                ·
              </span>
              <ul
                aria-label="Tags"
                className="flex min-w-0 [scrollbar-width:none] flex-wrap items-center gap-2 md:max-w-[35%] md:flex-nowrap md:overflow-x-auto [&::-webkit-scrollbar]:hidden"
              >
                {playground.tags.map((tag) => (
                  <li
                    key={tag}
                    className="max-w-full shrink-0 rounded-full bg-secondary px-2 py-1 text-xs wrap-anywhere text-secondary-foreground md:max-w-none md:wrap-normal"
                  >
                    <Link
                      href={`/browse?tags=${encodeURIComponent(tag)}`}
                      className="rounded-full transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
                    >
                      {tag}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3 md:justify-start">
          {isAuthor && (
            <LinkButton
              variant="default"
              href={`/playgrounds/${playground.id}/edit`}
            >
              Edit
            </LinkButton>
          )}
          <Button
            variant="destructive"
            ref={resetButton}
            disabled={!canReset}
            onClick={() => setResetOpen(true)}
          >
            Reset
          </Button>
        </div>
      </header>
      <AnimatePresence>
        {descriptionOpen && (
          <Dialog
            title="Description"
            onDismiss={() => setDescriptionOpen(false)}
          >
            <p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
              <MetadataText value={playground.description} />
            </p>
          </Dialog>
        )}
      </AnimatePresence>

      <DialogRoot open={resetOpen} onOpenChange={setResetOpen}>
        <AnimatePresence>
          {resetOpen && (
            <DialogContent
              closeLabel="Close Reset playground"
              aria-describedby={resetDescriptionId}
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                cancelButton.current?.focus();
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();

                if (resetConfirmed.current || resetButton.current?.disabled) {
                  sourceEditor.current
                    ?.querySelector<HTMLElement>('[role="textbox"], textarea')
                    ?.focus();
                } else {
                  resetButton.current?.focus();
                }

                resetConfirmed.current = false;
              }}
            >
              <DialogTitle>Reset playground?</DialogTitle>
              <p id={resetDescriptionId} className="text-sm">
                Discard your code and argument changes and restore the loaded
                example? Any active run and its output will be kept.
              </p>
              <div className="flex justify-end gap-2">
                <Button ref={cancelButton} onClick={() => setResetOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={!canReset}
                  onClick={() => {
                    resetConfirmed.current = true;
                    setSource(playground.source);
                    setArgs(playground.arguments);
                    setArgumentEntry("");
                    setArgumentError("");
                    setResetOpen(false);
                  }}
                >
                  Reset playground
                </Button>
              </div>
            </DialogContent>
          )}
        </AnimatePresence>
      </DialogRoot>

      <div
        className="grid min-h-0 flex-1 gap-2 text-card-foreground md:grid-cols-2 md:gap-0 md:overflow-hidden md:rounded-md md:border md:border-border md:bg-card"
        data-testid="playground-workspace"
      >
        <section
          aria-label="Documentation"
          className="flex h-[clamp(16rem,50svh,24rem)] min-h-0 min-w-0 flex-col overflow-hidden rounded-md border border-border bg-card md:h-auto md:overflow-visible md:rounded-none md:border-0 md:border-r"
        >
          <div className="flex min-h-9 items-center border-b border-border px-3 text-sm">
            Documentation
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-documentation p-5 text-documentation-foreground">
            <MarkdownPreview value={playground.markdown} />
          </div>
        </section>
        <section
          aria-label="Source code and arguments"
          className="flex h-[clamp(24rem,70svh,32rem)] min-h-0 min-w-0 flex-col overflow-y-auto rounded-md border border-border bg-card md:h-auto md:rounded-none md:border-0"
        >
          <div className="flex min-h-9 items-center justify-between gap-2 border-b border-border px-3 text-xs">
            <span>
              {language.filename} · {language.label}
            </span>
            <div className="flex items-center gap-2">
              <span className="whitespace-nowrap">
                {new TextEncoder().encode(source).length.toLocaleString()} /
                65,536 bytes
              </span>
              <EditorSettings />
            </div>
          </div>
          <div ref={sourceEditor} className="flex min-h-40 flex-1 flex-col">
            <CodeEditor
              ariaLabel={`${language.name || "Program"} source code`}
              language={language.editor_language}
              value={source}
              onChange={setSource}
              onSave={() => {}}
            />
          </div>
          <ExecutionTerminal
            language={language.key}
            accountId={userId ?? null}
            source={source}
            arguments={argumentText}
            onArgumentsError={(message) => {
              setArgumentError(message);
              setArgumentsOpen(true);
            }}
            playgroundId={playground.id}
            disabled={false}
            argumentsControl={
              <ArgumentControls
                open={argumentsOpen}
                onOpenChange={setArgumentsOpen}
                values={argumentValues}
                entry={argumentEntry}
                bytes={new TextEncoder().encode(argumentText).length}
                onEntryChange={(value) => {
                  setArgumentError("");
                  setArgumentEntry(value);
                }}
                onAdd={addArgument}
                onRemove={(index) => {
                  setArgs(
                    formatArguments(
                      argumentValues.filter(
                        (_, position) => position !== index,
                      ),
                    ),
                  );
                  setArgumentError("");
                }}
                invalid={Boolean(argumentError)}
                error={
                  argumentError ? (
                    <p role="alert" className="text-xs">
                      {argumentError}
                    </p>
                  ) : null
                }
              />
            }
          />
        </section>
      </div>
    </div>
  );
}
