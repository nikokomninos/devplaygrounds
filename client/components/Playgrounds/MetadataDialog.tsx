"use client";

import { useLanguages, useLanguage } from "@/lib/languages";
import { Select, SelectItem } from "@/components/ui/select";

/** Keeps metadata edits local until Apply; closing can discard unapplied changes. */

import { useEffect, useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useConfirmation } from "@/components/Common/use-confirmation";
import Dialog from "@/components/Common/Dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import MetadataText from "./MetadataText";
import { Icon } from "@iconify/react/offline";
import eyeIcon from "@iconify-icons/tabler/eye";
import editIcon from "@iconify-icons/tabler/pencil";
import {
  metadataErrors,
  normalizeTags,
  type PlaygroundMetadata,
} from "@/lib/playgrounds";

interface MetadataDialogProps {
  initial: PlaygroundMetadata;
  requireLanguage?: boolean;
  languageLocked?: boolean;
  languageChangeBlocked?: boolean;
  deleteAction?: ReactNode;
  onApply: (value: PlaygroundMetadata) => void;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

export default function MetadataDialog({
  initial,
  requireLanguage = false,
  languageLocked = false,
  languageChangeBlocked = false,
  deleteAction,
  onApply,
  onClose,
  onDirtyChange,
}: MetadataDialogProps) {
  const {
    languages,
    error: languageError,
    retry: retryLanguages,
  } = useLanguages();
  const languageInfo = useLanguage(initial.language ?? "cpp");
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
    if (!tag.trim()) return draft.tags;

    const tags = normalizeTags([...draft.tags, tag]);
    const errors = metadataErrors({ ...draft, tags });

    if (errors.tags) {
      setError(errors.tags);

      return null;
    }

    return tags;
  }

  function addTag() {
    const tags = withTag();

    if (!tags) return;

    setDraft({ ...draft, tags });
    setTag("");
    setError("");
  }

  function apply() {
    if (
      requireLanguage &&
      !languageLocked &&
      (!draft.language ||
        !languages?.some((item) => item.key === draft.language))
    ) {
      setError("Choose a supported language.");
      return;
    }
    const tags = withTag();

    if (!tags) return;

    const title = draft.title.trim();
    const description = draft.description.trim();
    const errors = metadataErrors({ title, description, tags });

    if (errors.title || errors.description) {
      setError(
        "Use at most 120 characters for the title and 500 for the description.",
      );

      return;
    }

    onApply({
      title,
      description,
      tags,
      ...(requireLanguage ? { language: draft.language } : {}),
    });
  }

  async function dismiss() {
    if (requireLanguage && !initial.language) {
      onClose();
      return;
    }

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
          {requireLanguage && (
            <div className="space-y-2">
              {languageLocked ? (
                <p className="text-sm font-medium">Language</p>
              ) : (
                <label
                  className="block text-sm font-medium"
                  htmlFor={`${fieldId}-language`}
                >
                  Language
                </label>
              )}
              {languageLocked ? (
                <>
                  <p className="text-sm">{languageInfo.label}</p>
                  <p className="text-xs">
                    Language cannot be changed after saving. Create a new
                    playground to use another language.
                  </p>
                </>
              ) : (
                <>
                  <Select
                    id={`${fieldId}-language`}
                    aria-label="Language"
                    placeholder="Choose a language"
                    value={draft.language ?? ""}
                    disabled={!languages || languageChangeBlocked}
                    onValueChange={(language) =>
                      setDraft({ ...draft, language })
                    }
                  >
                    {(languages ?? []).map((language) => (
                      <SelectItem key={language.key} value={language.key}>
                        {language.name}
                      </SelectItem>
                    ))}
                  </Select>
                  {draft.language && (
                    <p className="text-xs">
                      {
                        languages?.find((item) => item.key === draft.language)
                          ?.label
                      }
                    </p>
                  )}
                  {languageChangeBlocked && (
                    <p className="text-xs">
                      Language cannot change while a save is pending or needs
                      recovery.
                    </p>
                  )}
                  {languageError ? (
                    <div role="alert">
                      <p>Unable to load languages.</p>
                      <Button onClick={retryLanguages}>Retry languages</Button>
                    </div>
                  ) : (
                    !languages && <p role="status">Loading languages…</p>
                  )}
                </>
              )}
            </div>
          )}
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
                      className={`overflow-auto border border-transparent bg-transparent text-xs whitespace-pre-wrap text-foreground [&_code]:text-[length:inherit] ${field === "title" ? "h-8 px-2 py-1" : "min-h-[66px] px-3 py-2"}`}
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
                  className="flex items-center gap-1 rounded-full bg-secondary px-2 text-xs text-secondary-foreground"
                >
                  {value}
                  <button
                    type="button"
                    aria-label={`Remove tag ${value}`}
                    className="inline-flex h-6 w-4 shrink-0 cursor-pointer items-center justify-center p-0 transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-8 pointer-coarse:min-w-8"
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
              <Button
                type="submit"
                variant="constructive"
                disabled={requireLanguage && !languageLocked && !languages}
              >
                Apply
              </Button>
            </div>
          </div>
        </form>
      </Dialog>
    </>
  );
}
