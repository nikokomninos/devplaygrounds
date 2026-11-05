"use client";
import MetadataText from "./MetadataText";
import { useConfirmation } from "@/components/Common/use-confirmation";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import SourcePreview from "./SourcePreview";
import { Icon } from "@iconify/react/offline";
import cppIcon from "@iconify-icons/tabler/brand-cpp";
import dotsIcon from "@iconify-icons/tabler/dots";
import { AnimatePresence } from "motion/react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipProvider,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import maximizeIcon from "@iconify-icons/tabler/arrows-maximize";
import Button from "@/components/Common/Button";
import Dialog from "@/components/Common/Dialog";
import Spinner from "@/components/Common/Spinner";
import { deletePlayground, getPlayground } from "@/lib/playground-api";
import type {
  PlaygroundSummary,
  Playground,
  ApiProblem,
} from "@/lib/playgrounds";

interface PlaygroundCardProps {
  playground: PlaygroundSummary;
  onChange: () => void;
}

function updatedLabel(value: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(value)) / 60_000),
  );
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export default function PlaygroundCard({
  playground,
  onChange,
}: PlaygroundCardProps) {
  const { confirm, confirmation } = useConfirmation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);
  const [source, setSource] = useState<Playground | null>(null);
  const [sourceProblem, setSourceProblem] = useState<ApiProblem | null>(null);
  const request = useRef(0);
  useLayoutEffect(
    () => () => {
      request.current += 1;
      setOpen(false);
      setViewerOpen(false);
    },
    [],
  );
  function closeViewer() {
    request.current += 1;
    setViewerOpen(false);
  }
  async function expand() {
    const current = ++request.current;
    setViewerOpen(true);
    setSource(null);
    setSourceProblem(null);
    const result = await getPlayground(playground.id);
    if (current !== request.current) return;
    if (result.ok) {
      setSource(result.data);
      if (result.data.version > playground.version) onChange();
    } else setSourceProblem(result.problem);
  }
  async function remove() {
    setOpen(false);
    if (
      !(await confirm(
        `Delete “$<MetadataText value={playground.title || "Untitled playground"}/>” permanently?${playground.status === "PUBLISHED" ? " Its public link will stop working." : ""}`,
      ))
    )
      return;
    setBusy(true);
    const result = await deletePlayground(playground.id, playground.version);
    setBusy(false);
    if (result.ok) onChange();
    else if (result.problem.code === "version_conflict") {
      setError(
        "This playground changed. Review the refreshed card and confirm deletion again.",
      );
      onChange();
    } else setError(result.problem.detail);
  }

  return (
    <article className="flex min-w-0 flex-col rounded-md border border-border bg-card p-5 text-card-foreground">
      {confirmation}
      <div className="mb-4 flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm">
          <Icon icon={cppIcon} width={24} height={24} aria-hidden="true" />
          C++23
        </span>
        <div className="flex items-center gap-2">
          <span className="rounded-sm border border-border px-2 py-1 text-xs">
            {playground.status === "DRAFT" ? "Draft" : "Published"}
          </span>
          <DropdownMenu open={open} onOpenChange={setOpen}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Playground actions"
                disabled={busy}
              >
                {busy ? (
                  <Spinner size={4} label="Deleting playground" />
                ) : (
                  <Icon icon={dotsIcon} width={16} height={16} />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild onSelect={() => setOpen(false)}>
                <Link
                  href={`/playgrounds/${playground.id}/edit`}
                  onClick={() => setOpen(false)}
                >
                  Edit
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void remove()}>
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <h2 className="text-lg font-medium break-words">
        <Link
          href={`/playgrounds/${playground.id}/edit`}
          className="transition-opacity duration-150 hover:opacity-85 focus-visible:underline motion-reduce:transition-none"
        >
          <MetadataText value={playground.title || "Untitled playground"} />
        </Link>
      </h2>
      <p className="mt-2 line-clamp-2 text-sm leading-relaxed">
        <MetadataText value={playground.description} />
      </p>
      {playground.tags.length > 0 && (
        <ul aria-label="Tags" className="mt-4 flex flex-wrap gap-2">
          {playground.tags.map((tag) => (
            <li
              key={tag}
              className="max-w-full rounded-full bg-secondary px-2 py-1 text-xs break-all text-secondary-foreground"
            >
              {tag}
            </li>
          ))}
        </ul>
      )}
      <div className="relative mt-4 rounded-sm border border-border bg-muted p-3 text-foreground">
        <pre
          aria-label="Code preview"
          className="h-30 overflow-hidden pr-7 font-mono text-xs leading-5"
        >
          <SourcePreview
            source={playground.source_preview || "// Empty source"}
          />
        </pre>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="absolute top-1 right-1"
                aria-label="Expand code"
                onClick={() => void expand()}
              >
                <Icon icon={maximizeIcon} width={14} height={14} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>View saved source</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
      <AnimatePresence>
        {viewerOpen && (
          <Dialog title="Saved source" onDismiss={closeViewer}>
            {source ? (
              <>
                <p className="mb-3 text-sm">
                  Updated{" "}
                  <time dateTime={source.updated_at}>
                    {new Date(source.updated_at).toLocaleString()}
                  </time>{" "}
                  · version {source.version}
                </p>
                <pre
                  aria-label="Full source code"
                  tabIndex={0}
                  className="max-h-[60dvh] overflow-auto rounded-sm border border-border bg-card p-4 font-mono text-sm text-card-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <SourcePreview source={source.source || "// Empty source"} />
                </pre>
              </>
            ) : sourceProblem ? (
              <div>
                <p role="alert">{sourceProblem.detail}</p>
                <Button className="mt-3" onClick={() => void expand()}>
                  Retry
                </Button>
              </div>
            ) : (
              <Spinner label="Loading saved source" />
            )}
          </Dialog>
        )}
      </AnimatePresence>
      <p className="mt-auto pt-5 text-xs text-muted-foreground">
        Updated{" "}
        <time dateTime={playground.updated_at} suppressHydrationWarning>
          {updatedLabel(playground.updated_at)}
        </time>
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm">
          {error}
        </p>
      )}
    </article>
  );
}
