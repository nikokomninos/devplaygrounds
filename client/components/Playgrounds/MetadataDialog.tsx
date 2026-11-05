"use client";
import { useConfirmation } from "@/components/Common/use-confirmation";

import { useEffect, useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Dialog from "@/components/Common/Dialog";
import Button from "@/components/Common/Button";
import Input from "@/components/Common/Input";
import Textarea from "@/components/Common/Textarea";
import MetadataText from "./MetadataText";
import { Icon } from "@iconify/react/offline";
import eyeIcon from "@iconify-icons/tabler/eye";
import editIcon from "@iconify-icons/tabler/pencil";
import type { PlaygroundContent } from "@/lib/playgrounds";

export type PlaygroundMetadata = Pick<
  PlaygroundContent,
  "title" | "description" | "tags"
>;
interface MetadataDialogProps {
  initial: PlaygroundMetadata;
  deleteAction?: ReactNode;
  onApply: (value: PlaygroundMetadata) => void;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

export default function MetadataDialog({
  initial,
  deleteAction,
  onApply,
  onClose,
  onDirtyChange,
}: MetadataDialogProps) {
  const reducedMotion = useReducedMotion();
  const { confirm, confirmation } = useConfirmation();
  const [original] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState(false);
  const fieldId = useId();
  const [tag, setTag] = useState("");
  const [error, setError] = useState("");
  const dirty =
    JSON.stringify(original) !== JSON.stringify(draft) || tag !== "";
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  function withTag() {
    const normalized = tag.trim().toLowerCase().replace(/\s+/g, "_");
    if (!normalized) return draft.tags;
    if (!/^[a-z0-9_-]{2,30}$/.test(normalized)) {
      setError(
        "Tags must use 2–30 letters, digits, underscores, or hyphens. Spaces become underscores.",
      );
      return null;
    }
    const tags = [...new Set([...draft.tags, normalized])];
    if (tags.length > 5) {
      setError("Use at most five tags.");
      return null;
    }
    return tags.sort();
  }
  function addTag() {
    const tags = withTag();
    if (!tags) return;
    setDraft({ ...draft, tags });
    setTag("");
    setError("");
  }
  function apply() {
    const tags = withTag();
    if (!tags) return;
    const title = draft.title.trim();
    const description = draft.description.trim();
    if (
      Array.from(title).length > 120 ||
      Array.from(description).length > 500
    ) {
      setError(
        "Use at most 120 characters for the title and 500 for the description.",
      );
      return;
    }
    onApply({ title, description, tags });
  }
  async function dismiss() {
    if (!dirty || (await confirm("Discard unapplied metadata changes?")))
      onClose();
  }
  return (
    <>
      {confirmation}
      <Dialog title="Playground settings" onDismiss={dismiss}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
        >
          {(["title", "description"] as const).map((field) => (
            <div key={field} className="flex flex-col gap-1 text-sm">
              <div className="flex items-center gap-1">
                <label htmlFor={`${fieldId}-${field}`}>
                  {field === "title" ? "Title" : "Description"}
                </label>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${preview ? "Edit" : "Preview"} ${field}`}
                  aria-pressed={preview}
                  title={preview ? "Edit text" : "Preview formatting"}
                  onClick={() => setPreview(!preview)}
                >
                  <Icon
                    icon={preview ? editIcon : eyeIcon}
                    width={15}
                    height={15}
                  />
                </Button>
              </div>
              <AnimatePresence initial={false} mode="wait">
                <motion.div
                  key={preview ? "preview" : "edit"}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.09 }}
                >
                  {preview ? (
                    <div
                      id={`${fieldId}-${field}`}
                      role="region"
                      aria-label={`${field} preview`}
                      className={`overflow-auto border border-transparent bg-transparent text-xs whitespace-pre-wrap text-foreground [&_code]:text-[length:inherit] ${field === "title" ? "h-8 px-2 py-1 pointer-coarse:h-11" : "min-h-[66px] px-3 py-2"}`}
                    >
                      <MetadataText value={draft[field]} />
                    </div>
                  ) : field === "title" ? (
                    <Input
                      id={`${fieldId}-${field}`}
                      data-initial-focus
                      value={draft.title}
                      onChange={(event) =>
                        setDraft({ ...draft, title: event.target.value })
                      }
                    />
                  ) : (
                    <Textarea
                      id={`${fieldId}-${field}`}
                      rows={3}
                      value={draft.description}
                      onChange={(event) =>
                        setDraft({ ...draft, description: event.target.value })
                      }
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          ))}
          <div>
            <p className="mb-2 text-sm">Tags</p>
            <ul aria-label="Tags" className="mb-2 flex flex-wrap gap-2">
              {draft.tags.map((value) => (
                <li
                  key={value}
                  className="flex items-center gap-2 rounded-full bg-secondary px-2 text-sm text-secondary-foreground"
                >
                  {value}
                  <button
                    type="button"
                    aria-label={`Remove tag ${value}`}
                    className="min-h-7 min-w-7 cursor-pointer px-1 transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        tags: draft.tags.filter((item) => item !== value),
                      })
                    }
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-2">
              <Input
                aria-label="Add tag"
                aria-describedby="tag-help"
                className="min-w-0 flex-1"
                value={tag}
                onChange={(event) => setTag(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addTag();
                  }
                }}
              />
              <Button onClick={addTag}>Add</Button>
            </div>
            <p id="tag-help" className="mt-1 text-xs">
              Up to five tags. Spaces become underscores.
            </p>
          </div>
          {error && (
            <p role="alert" className="text-sm">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-end justify-between gap-3">
            {deleteAction}
            <div className="ml-auto flex gap-2">
              <Button onClick={onClose}>Cancel</Button>
              <Button type="submit">Apply</Button>
            </div>
          </div>
        </form>
      </Dialog>
    </>
  );
}
