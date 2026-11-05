"use client";
import { useConfirmation } from "@/components/Common/use-confirmation";

import { useEffect, useState, type ReactNode } from "react";
import Dialog from "@/components/Common/Dialog";
import Button from "@/components/Common/Button";
import Input from "@/components/Common/Input";
import Textarea from "@/components/Common/Textarea";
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
  const { confirm, confirmation } = useConfirmation();
  const [original] = useState(initial);
  const [draft, setDraft] = useState(initial);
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
          <label className="flex flex-col gap-1 text-sm">
            Title
            <Input
              data-initial-focus
              value={draft.title}
              onChange={(event) =>
                setDraft({ ...draft, title: event.target.value })
              }
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Description
            <Textarea
              rows={3}
              value={draft.description}
              onChange={(event) =>
                setDraft({ ...draft, description: event.target.value })
              }
            />
          </label>
          <div>
            <p className="mb-2 text-sm">Tags</p>
            <ul aria-label="Tags" className="mb-2 flex flex-wrap gap-2">
              {draft.tags.map((value) => (
                <li
                  key={value}
                  className="flex items-center gap-2 rounded-sm bg-secondary px-2 text-sm text-secondary-foreground"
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
