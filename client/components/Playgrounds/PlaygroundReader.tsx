"use client";

/** Keeps reader experiments separate from the author's saved example. */
import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import LinkButton from "@/components/Common/LinkButton";
import Spinner from "@/components/Common/Spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const [source, setSource] = useState(playground.source);
  const [args, setArgs] = useState(playground.arguments);
  const [argumentsOpen, setArgumentsOpen] = useState(false);
  const { userId } = useAuth();

  return (
    <div className="flex w-full flex-col gap-4 px-4 py-4 md:h-[calc(100dvh-3rem)] md:min-h-0 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-medium">
            <MetadataText value={playground.title} />
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            By{" "}
            <Link
              href={`/users/${encodeURIComponent(playground.author.username)}`}
              className="text-foreground transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
            >
              {playground.author.display_name || playground.author.username}
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isAuthor && (
            <LinkButton href={`/playgrounds/${playground.id}/edit`}>
              Edit
            </LinkButton>
          )}
          <Button
            onClick={() => {
              setSource(playground.source);
              setArgs(playground.arguments);
            }}
          >
            Reset
          </Button>
        </div>
      </header>
      <p className="text-sm">
        <MetadataText value={playground.description} />
      </p>
      {playground.tags.length > 0 && (
        <ul aria-label="Tags" className="flex flex-wrap gap-2">
          {playground.tags.map((tag) => (
            <li
              key={tag}
              className="rounded-full bg-secondary px-2 py-1 text-xs text-secondary-foreground"
            >
              {tag}
            </li>
          ))}
        </ul>
      )}
      <div
        className="grid min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-card text-card-foreground md:grid-cols-2"
        data-testid="playground-workspace"
      >
        <section
          aria-label="Documentation"
          className="flex min-h-0 min-w-0 flex-col border-b border-border md:border-r md:border-b-0"
        >
          <div className="flex min-h-9 items-center border-b border-border px-3 text-sm pointer-coarse:min-h-11">
            Documentation
          </div>
          <div className="min-h-[24rem] flex-1 overflow-y-auto bg-background p-5 text-foreground md:min-h-0">
            <MarkdownPreview value={playground.markdown} />
          </div>
        </section>
        <section
          aria-label="Source code and arguments"
          className="flex h-[32rem] min-h-0 min-w-0 flex-col overflow-y-auto md:h-auto"
        >
          <div className="flex min-h-9 items-center justify-between gap-2 border-b border-border px-3 text-xs pointer-coarse:min-h-11">
            <span>main.cpp · C++23</span>
            <div className="flex items-center gap-2">
              <span className="whitespace-nowrap">
                {new TextEncoder().encode(source).length.toLocaleString()} /
                65,536 bytes
              </span>
              <EditorSettings />
            </div>
          </div>
          <div className="flex min-h-40 flex-1 flex-col">
            <CodeEditor value={source} onChange={setSource} onSave={() => {}} />
          </div>
          <ExecutionTerminal
            accountId={userId ?? null}
            source={source}
            arguments={args}
            playgroundId={playground.id}
            disabled={false}
            argumentsControl={
              <div className="ml-auto flex min-h-8 max-w-[70%] min-w-0 items-center justify-end gap-2">
                {argumentsOpen && (
                  <Input
                    aria-label="Command-line arguments"
                    className="min-w-0 font-mono"
                    value={args}
                    onChange={(event) => setArgs(event.target.value)}
                  />
                )}
                <button
                  type="button"
                  aria-label="Arguments"
                  aria-expanded={argumentsOpen}
                  onClick={() => setArgumentsOpen(!argumentsOpen)}
                  className="flex min-h-7 shrink-0 cursor-pointer items-center gap-1 text-xs transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-11"
                >
                  {argumentsOpen ? "−" : "Arguments +"}
                </button>
              </div>
            }
          />
        </section>
      </div>
    </div>
  );
}
