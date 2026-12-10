"use client";

import codeIcon from "@iconify-icons/tabler/code";
import { useLanguage } from "@/lib/languages";

import MetadataText from "./MetadataText";
import { useConfirmation } from "@/components/Common/use-confirmation";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import ProfileAvatar from "@/components/Profile/ProfileAvatar";
import { useRouter } from "next/navigation";
import SourcePreview from "./SourcePreview";
import { Icon } from "@iconify/react/offline";
import cppIcon from "@iconify-icons/kineticons/cpp-logo-filled";
import pythonIcon from "@iconify-icons/kineticons/python-logo-filled";
import javascriptIcon from "@iconify-icons/kineticons/javascript-logo-filled";
import maximizeIcon from "@iconify-icons/tabler/arrows-maximize";
import {
  Tooltip,
  TooltipProvider,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import dotsIcon from "@iconify-icons/tabler/dots";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import Dialog from "@/components/Common/Dialog";
import Spinner from "@/components/Common/Spinner";
import {
  deletePlayground,
  getPlayground,
  getPublicPlayground,
} from "@/lib/playground-api";
import type {
  PlaygroundSummary,
  Playground,
  ApiProblem,
} from "@/lib/playgrounds";

const languageIcons: Record<string, typeof cppIcon> = {
  cpp: cppIcon,
  python: pythonIcon,
  javascript: javascriptIcon,
};

interface PlaygroundCardProps {
  playground: PlaygroundSummary;
  onChange?: () => void;
  publicView?: boolean;
  canManage?: boolean;
  author?: {
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
  dateLabel?: "Published" | "Updated";
  dateValue?: string;
  onTagClick?: (tag: string) => void;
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
  publicView = false,
  canManage = true,
  author,
  dateLabel,
  dateValue,
  onTagClick,
}: PlaygroundCardProps) {
  const language = useLanguage(playground.language);
  const reduceMotion = useReducedMotion();
  const router = useRouter();
  const refresh = onChange ?? router.refresh;
  const Title = publicView ? "h3" : "h2";
  const { confirm, confirmation } = useConfirmation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [descriptionClamped, setDescriptionClamped] = useState(false);
  const description = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const element = description.current;

    if (!element) return;

    const measure = () =>
      setDescriptionClamped(element.scrollHeight > element.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);

    return () => observer.disconnect();
  }, [playground.description]);
  const [source, setSource] = useState<Playground | null>(null);
  const [sourceProblem, setSourceProblem] = useState<ApiProblem | null>(null);
  const request = useRef(0);
  const actionsTrigger = useRef<HTMLButtonElement>(null);
  useLayoutEffect(
    () => () => {
      request.current += 1;
      setOpen(false);
      setViewerOpen(false);
      setDescriptionOpen(false);
    },
    [],
  );

  function closeViewer() {
    request.current += 1;
    setViewerOpen(false);
    actionsTrigger.current?.focus();
  }

  async function expand() {
    const current = ++request.current;
    setOpen(false);
    setViewerOpen(true);
    setSource(null);
    setSourceProblem(null);
    const result = await (publicView
      ? getPublicPlayground(playground.id)
      : getPlayground(playground.id));

    if (current !== request.current) return;

    if (result.ok) {
      setSource(result.data);

      if (result.data.version > playground.version) refresh();
    } else setSourceProblem(result.problem);
  }

  async function remove() {
    setOpen(false);

    if (
      !(await confirm(
        `Delete “${playground.title || "Untitled playground"}” permanently?${playground.status === "PUBLISHED" ? " Its public link will stop working." : ""}`,
        { actionLabel: "Delete", actionVariant: "destructive" },
      ))
    )
      return;

    setBusy(true);
    const result = await deletePlayground(playground.id, playground.version);
    setBusy(false);

    if (result.ok) refresh();
    else if (result.problem.code === "version_conflict") {
      setError(
        "This playground changed. Review the refreshed card and confirm deletion again.",
      );

      refresh();
    } else setError(result.problem.detail);
  }

  return (
    <article
      className={`relative flex min-w-0 flex-col rounded-md border border-border bg-card p-5 text-card-foreground ${publicView ? "transition-colors duration-150 hover:bg-card/85 has-[:focus-visible]:bg-card/85 motion-reduce:transition-none" : ""}`}
    >
      {publicView && (
        <Link
          href={`/playgrounds/${playground.id}`}
          aria-label={playground.title || "Untitled playground"}
          className="absolute inset-0 z-10 rounded-md focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
        />
      )}
      {confirmation}
      <div className="mb-4 flex items-center justify-between gap-3">
        <span className="relative z-20 flex cursor-text items-center gap-2 text-sm select-text">
          <Icon
            icon={languageIcons[playground.language] ?? codeIcon}
            width={24}
            height={24}
            aria-hidden="true"
          />
          {language.name}
        </span>
        <div className="relative z-20 flex items-center gap-2">
          {!publicView && (
            <span className="inline-flex h-6 items-center rounded-sm border border-border px-2 text-xs">
              {playground.status === "DRAFT" ? "Draft" : "Published"}
            </span>
          )}
          {canManage && (
            <DropdownMenu open={open} onOpenChange={setOpen}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  ref={actionsTrigger}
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
                {!publicView && playground.status === "PUBLISHED" && (
                  <DropdownMenuItem asChild onSelect={() => setOpen(false)}>
                    <Link
                      href={`/playgrounds/${playground.id}`}
                      onClick={() => setOpen(false)}
                    >
                      View Public
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => void expand()}>
                  View saved source
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void remove()}>
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      {author && (
        <Link
          href={`/users/${encodeURIComponent(author.username)}`}
          aria-label={`@${author.username}`}
          className="relative z-20 mb-3 flex w-fit max-w-full items-center gap-2 rounded-sm text-sm transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
        >
          <ProfileAvatar
            username={author.username}
            imageUrl={author.avatar_url}
            isOwner={false}
            size="compact"
          />
          <span className="truncate">@{author.username}</span>
        </Link>
      )}
      <Title
        className={`pointer-events-none text-lg font-medium break-words ${publicView && canManage ? "pr-7" : ""}`}
      >
        <span className="pointer-events-auto relative z-20 cursor-text select-text">
          <MetadataText value={playground.title || "Untitled playground"} />
        </span>
      </Title>
      <div className="mt-2">
        <p
          ref={description}
          className={`pointer-events-none line-clamp-2 min-h-10 text-sm leading-5 [overflow-wrap:anywhere] ${playground.description.trim() ? "" : "text-muted-foreground"}`}
        >
          <span className="pointer-events-auto relative z-20 cursor-text select-text">
            {playground.description.trim() ? (
              <MetadataText value={playground.description} />
            ) : (
              "No description"
            )}
          </span>
        </p>
        <div className="h-5">
          {descriptionClamped && (
            <button
              type="button"
              onClick={() => setDescriptionOpen(true)}
              className="relative z-20 cursor-pointer text-xs text-muted-foreground underline transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
            >
              Read more
            </button>
          )}
        </div>
      </div>
      <div className="mt-4 min-h-6">
        {playground.tags.length > 0 ? (
          <ul aria-label="Tags" className="flex flex-wrap gap-2">
            {playground.tags.map((tag) => (
              <li
                key={tag}
                className="relative z-20 max-w-full cursor-text rounded-full bg-secondary px-2 py-1 text-xs break-all text-secondary-foreground select-text"
              >
                {publicView ? (
                  onTagClick ? (
                    <button
                      type="button"
                      onClick={() => onTagClick(tag)}
                      className="cursor-pointer rounded-full transition-[opacity,box-shadow] duration-150 hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none"
                    >
                      {tag}
                    </button>
                  ) : (
                    <Link
                      href={`/browse?tags=${encodeURIComponent(tag)}`}
                      className="rounded-full transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
                    >
                      {tag}
                    </Link>
                  )
                ) : (
                  tag
                )}
              </li>
            ))}
          </ul>
        ) : (
          <span className="relative z-20 cursor-text text-xs text-muted-foreground select-text">
            No tags
          </span>
        )}
      </div>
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
      <div className="relative z-20 mt-4 rounded-sm border border-border bg-muted p-3 text-foreground">
        <pre
          aria-label="Code preview"
          className={`${publicView ? "max-h-30" : "h-30 leading-5"} overflow-hidden pr-7 font-mono text-xs`}
        >
          <SourcePreview
            language={language.editor_language}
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
              <motion.div
                className="grid gap-4"
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: reduceMotion ? 0 : 0.15 }}
              >
                <p className="mb-3 text-sm">
                  <span>{language.label} · </span>Updated{" "}
                  <time dateTime={source.updated_at}>
                    {new Date(source.updated_at).toLocaleString()}
                  </time>
                  {source.status === "PUBLISHED" && (
                    <> · Version {source.public_version}</>
                  )}
                </p>
                <pre
                  aria-label="Full source code"
                  tabIndex={0}
                  className="max-h-[60dvh] min-h-[min(16rem,60dvh)] overflow-auto rounded-sm border border-border bg-card p-4 font-mono text-sm text-card-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <SourcePreview
                    language={language.editor_language}
                    source={source.source || "// Empty source"}
                  />
                </pre>
              </motion.div>
            ) : sourceProblem ? (
              <div>
                <p role="alert">{sourceProblem.detail}</p>
                <Button className="mt-3" onClick={() => void expand()}>
                  Retry
                </Button>
              </div>
            ) : (
              <div role="status" aria-label="Loading saved source">
                <span className="sr-only">Loading saved source</span>
                <div aria-hidden="true" className="grid gap-4">
                  <p className="mb-3 text-sm">
                    {language.label} · Updated{" "}
                    <span className="inline-block h-4 w-40 max-w-full animate-pulse rounded-sm bg-muted align-middle motion-reduce:animate-none" />
                  </p>
                  <div className="h-[min(16rem,60dvh)] overflow-hidden rounded-sm border border-border bg-card p-4">
                    <div className="animate-pulse space-y-2 motion-reduce:animate-none">
                      {[
                        "w-2/3",
                        "w-1/2",
                        "w-3/4",
                        "ml-4 w-1/2",
                        "ml-4 w-2/3",
                        "ml-8 w-1/3",
                        "ml-4 w-1/2",
                        "w-1/4",
                        "w-3/4",
                        "w-1/3",
                      ].map((width, index) => (
                        <div
                          key={index}
                          className={`h-3 rounded-sm bg-muted ${width}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Dialog>
        )}
      </AnimatePresence>
      {(!publicView || (dateLabel && dateValue)) && (
        <p className="relative z-20 mt-auto pt-5 text-xs text-muted-foreground">
          {dateLabel ?? "Updated"}{" "}
          <time
            dateTime={dateValue ?? playground.updated_at}
            suppressHydrationWarning
          >
            {updatedLabel(dateValue ?? playground.updated_at)}
          </time>
        </p>
      )}
      <AnimatePresence>
        {error && (
          <Dialog title="Delete failed" onDismiss={() => setError("")}>
            <p role="alert" className="text-sm">
              {error}
            </p>
            <div className="flex justify-end">
              <Button onClick={() => setError("")}>Close</Button>
            </div>
          </Dialog>
        )}
      </AnimatePresence>
    </article>
  );
}
