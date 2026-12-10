"use client";

import { useLanguages } from "./languages";

/** Owns playground edits, save retries, conflict recovery, and deletion. */
import { useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useConfirmation } from "@/components/Common/use-confirmation";
import { contentErrors, fieldError } from "./playgrounds";
import { formatArguments, parseArguments } from "./arguments";
import { metadataMarkdown } from "./metadata-format";
import type {
  ApiProblem,
  FieldErrors,
  Playground,
  PlaygroundContent,
  PlaygroundMetadata,
} from "./playgrounds";
import {
  createPlayground,
  deletePlayground,
  getPlayground,
  updatePlayground,
  setPublication,
} from "./playground-api";

const starterContent: PlaygroundContent = {
  title: "",
  description: "",
  language: "",
  markdown: "",
  arguments: "",
  tags: [],
  source: "",
};

/** Copies editable fields so saved identity and version never enter a save body. */
function contentOf(value: PlaygroundContent): PlaygroundContent {
  return {
    title: value.title,
    description: value.description,
    language: value.language,
    markdown: value.markdown,
    source: value.source,
    arguments: value.arguments,
    tags: value.tags,
  };
}

const same = (first: unknown, second: unknown) =>
  JSON.stringify(first) === JSON.stringify(second);

/**
 * Keeps unsaved edits and the saved version together, and coordinates mutations.
 * Pending requests are invalidated when navigation hides or unmounts the editor.
 */
export function usePlaygroundEditor(
  initial: Playground | null,
  accountId: string,
  saveBlocked = false,
) {
  const { confirm, confirmation, confirming } = useConfirmation();
  const publicationFocus = useRef<HTMLElement | null>(null);
  const { isLoaded, userId } = useAuth();
  const [values, setValues] = useState(() =>
    contentOf(initial ?? starterContent),
  );

  const { languages } = useLanguages();
  const [initialized, setInitialized] = useState(initial !== null);
  const latest = useRef(values);
  const [argumentEntry, setEntry] = useState("");
  const pendingArgument = useRef("");
  const [saved, setSaved] = useState(initial);
  const generationEligible = useRef(initial === null);
  const [activity, setActivity] = useState<"saving" | "deleting" | null>(null);
  const busy = activity === "saving";
  const deleting = activity === "deleting";
  const pending = useRef(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const active = useRef(false);
  const operation = useRef(0);
  useLayoutEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
      operation.current += 1;
      pending.current = false;
      setActivity(null);
    };
  }, []);

  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const [problemTitle, setProblemTitle] = useState("Save failed");
  const [conflicted, setConflicted] = useState(false);

  const saveAuthorized =
    isLoaded && userId === accountId && !saveBlocked && !conflicted;
  const latestSaveAuthorized = useRef(saveAuthorized);
  useLayoutEffect(() => {
    latestSaveAuthorized.current = saveAuthorized;
  }, [saveAuthorized]);

  function reportProblem(value: ApiProblem) {
    setProblem(value);

    if (value.code === "version_conflict") setConflicted(true);
  }

  function showPublicationErrors(
    errors: FieldErrors | undefined,
    publish: boolean,
    detail?: string,
  ) {
    const fields: Record<string, string> = {
      title: "Title (Settings)",
      description: "Description (Settings)",
      tags: "Tags (Settings)",
      markdown: "Documentation (Write)",
      source: "Source code (code editor)",
      arguments: "Arguments (Arguments)",
    };
    const messages = Object.keys(errors ?? {}).flatMap((field) => {
      const message = fieldError(errors, field);

      return message ? [`${fields[field] ?? field}: ${message}`] : [];
    });

    if (errors?.arguments) {
      setProblem({
        type: "about:blank",
        title: "Invalid arguments",
        status: 400,
        code: "validation_error",
        detail: messages.join("\n\n"),
        errors,
      });
      return;
    }

    setProblem(null);

    void confirm(
      `Fix the following fields, then try again.\n\n${messages.join("\n\n") || detail || "Check the playground content and try again."}`,
      {
        title: publish
          ? "Cannot publish playground"
          : "Cannot update playground",
        actionLabel: null,
        cancelLabel: "Close",
        cancelVariant: "default",
        returnFocus: publish ? publicationFocus.current : undefined,
      },
    );
  }

  function reportPublicationProblem(value: ApiProblem, publish: boolean) {
    if (value.code === "validation_error")
      showPublicationErrors(value.errors, publish, value.detail);
    else reportProblem(value);
  }

  /** Initial publication exposes saved content, so validate that snapshot before confirmation. */
  function validatePublication() {
    if (!saved) return false;

    if (
      document.activeElement instanceof HTMLElement &&
      !document.activeElement.closest('[role="alertdialog"]')
    )
      publicationFocus.current = document.activeElement;

    const errors = contentErrors(contentOf(saved), true);

    if (!Object.keys(errors).length) return true;

    showPublicationErrors(errors, true);

    return false;
  }

  const creation = useRef<{
    requestId: string;
    content: PlaygroundContent;
  } | null>(null);

  const [creationPending, setCreationPending] = useState(false);

  const dirty =
    saved === null || !same(values, contentOf(saved)) || argumentEntry !== "";
  const accountChanged = isLoaded && Boolean(userId) && userId !== accountId;

  function setField<K extends keyof PlaygroundContent>(
    field: K,
    value: PlaygroundContent[K],
  ) {
    if (field === "markdown") generationEligible.current = false;

    latest.current = { ...latest.current, [field]: value };
    setValues(latest.current);
  }

  function setArgumentEntry(value: string) {
    pendingArgument.current = value;
    setEntry(value);
  }

  function changeArguments(args: string[]) {
    const text = formatArguments(args);

    try {
      parseArguments(text);
    } catch (error) {
      setProblem({
        type: "about:blank",
        title: "Invalid arguments",
        status: 400,
        code: "validation_error",
        detail: "Check the arguments before saving.",
        errors: {
          arguments:
            error instanceof Error ? error.message : "Invalid arguments.",
        },
      });

      return false;
    }

    setField("arguments", text);
    setProblem((previous) =>
      previous?.title === "Invalid arguments" ? null : previous,
    );

    return true;
  }

  function addArgument() {
    if (
      !changeArguments([
        ...parseArguments(latest.current.arguments),
        pendingArgument.current,
      ])
    )
      return false;

    setArgumentEntry("");

    return true;
  }

  function removeArgument(index: number) {
    changeArguments(
      parseArguments(latest.current.arguments).filter(
        (_, item) => item !== index,
      ),
    );
  }

  async function applyMetadata(metadata: PlaygroundMetadata) {
    const current = latest.current;
    const languageKey = metadata.language ?? current.language;
    const language = languages?.find((item) => item.key === languageKey);

    const switching = languageKey !== current.language;

    if (
      (switching || !initialized) &&
      (!language || !language.execution_available)
    )
      return false;

    if (
      switching &&
      (saved || pending.current || creation.current || conflicted)
    )
      return false;

    if (switching && initialized) {
      const oldStarter = languages?.find(
        (item) => item.key === current.language,
      )?.starter;

      if (
        (current.source !== oldStarter ||
          current.arguments ||
          pendingArgument.current) &&
        !(await confirm(
          "This replaces your source with the new language starter and clears arguments. Documentation and other settings are preserved.",
          {
            title: "Change language and replace source?",
            actionLabel: "Change language",
            actionVariant: "destructive",
          },
        ))
      )
        return false;
    }

    if (
      latest.current !== current ||
      (switching && (pending.current || creation.current))
    )
      return false;

    if (switching) {
      pendingArgument.current = "";
      setEntry("");
    }

    let markdown = current.markdown;

    if (generationEligible.current && !markdown) {
      // CommonMark backslash escapes cover ASCII punctuation, including HTML/entities.
      markdown = [
        metadata.title
          ? `# ${metadataMarkdown(metadata.title.replace(/[\r\n]+/g, " "))}`
          : "",
        metadataMarkdown(metadata.description.replace(/[\r\n]+/g, " ")),
      ]
        .filter(Boolean)
        .join("\n\n");
    }

    generationEligible.current = false;
    latest.current = {
      ...current,
      ...metadata,
      language: languageKey,
      markdown,
      source: switching && language ? language.starter : current.source,
      arguments: switching ? "" : current.arguments,
    };
    setValues(latest.current);
    setInitialized(true);
    return true;
  }

  function identify(record: Playground) {
    generationEligible.current = false;
    setSaved(record);
    const path = `/playgrounds/${record.id}/edit`;

    if (window.location.pathname === "/playgrounds/new") {
      // Keep this editor and its live execution mounted through the first save.
      window.history.replaceState(window.history.state, "", path);
    }
  }

  /** Applies saved normalization only where the author has not made newer edits. */
  function accept(record: Playground, snapshot: PlaygroundContent) {
    identify(record);
    const current = latest.current;
    const next = { ...current };

    for (const field of Object.keys(snapshot) as (keyof PlaygroundContent)[]) {
      if (same(current[field], snapshot[field])) {
        Object.assign(next, { [field]: record[field] });
      }
    }

    latest.current = next;
    setValues(next);
  }

  /** Saves a snapshot while keeping later edits and recoverable creation identity. */
  async function save() {
    if (
      !initialized ||
      saveBlocked ||
      pending.current ||
      !isLoaded ||
      conflicted ||
      !dirty
    )
      return;

    setProblemTitle("Save failed");

    if (userId !== accountId) {
      setProblem({
        type: "about:blank",
        title: "Sign-in required",
        status: userId ? 403 : 401,
        code: userId ? "account_changed" : "not_authenticated",
        detail: userId
          ? "Return to the original account before saving. Your edits are still here."
          : "Sign in in another tab, then return and save again.",
      });

      return;
    }

    const published = saved?.status === "PUBLISHED";

    // Published updates must not consume pending argument text before confirmation.
    if (!published && pendingArgument.current !== "" && !addArgument()) return;

    const argumentSnapshot = latest.current.arguments;
    const entrySnapshot = published ? pendingArgument.current : "";
    const snapshot = contentOf(latest.current);
    let argumentError: string | undefined;

    try {
      if (entrySnapshot !== "") {
        snapshot.arguments = formatArguments([
          ...parseArguments(snapshot.arguments),
          entrySnapshot,
        ]);
      }
    } catch (error) {
      argumentError =
        error instanceof Error ? error.message : "Invalid arguments.";
    }

    const errors = contentErrors(snapshot, published);

    if (argumentError) errors.arguments = argumentError;

    if (Object.keys(errors).length) {
      if (published) showPublicationErrors(errors, false);
      else
        setProblem({
          type: "about:blank",
          title: "Invalid content",
          status: 400,
          code: "validation_error",
          detail: "Check the fields before saving.",
          errors,
        });

      return;
    }

    if (published) {
      const confirmationOperation = operation.current;
      const confirmed = await confirm(
        "These changes will immediately update the public playground. Anyone viewing it will see the saved changes.",
        {
          title: "Update published playground?",
          actionLabel: "Update playground",
          actionVariant: "constructive",
          cancelVariant: "destructive",
        },
      );

      // The dialog can outlive its account, editor, or saved version.
      if (
        !confirmed ||
        !active.current ||
        !latestSaveAuthorized.current ||
        pending.current ||
        operation.current !== confirmationOperation
      )
        return;
    }

    pending.current = true;
    const run = ++operation.current;
    setActivity("saving");
    setProblem(null);

    try {
      if (saved) {
        const result = await updatePlayground(
          saved.id,
          { ...snapshot, version: saved.version },
          accountId,
        );

        if (!active.current || run !== operation.current) return;

        if (result.ok) {
          // Consume pending text only after acceptance, and preserve newer edits.
          if (
            entrySnapshot !== "" &&
            pendingArgument.current === entrySnapshot &&
            latest.current.arguments === argumentSnapshot
          ) {
            setField("arguments", snapshot.arguments);
            setArgumentEntry("");
          }

          accept(result.data, snapshot);
        } else if (published) reportPublicationProblem(result.problem, false);
        else reportProblem(result.problem);

        return;
      }

      // Reuse both identity and content after a lost response to avoid a second draft.
      creation.current ??= {
        requestId: crypto.randomUUID(),
        content: snapshot,
      };

      setCreationPending(true);
      const attempt = creation.current;
      const result = await createPlayground(
        { ...attempt.content, request_id: attempt.requestId },
        accountId,
      );

      if (!active.current || run !== operation.current) return;

      if (!result.ok) {
        setProblem(result.problem);

        if (
          result.problem.status >= 400 &&
          result.problem.status < 500 &&
          result.problem.status !== 410
        ) {
          creation.current = null;
          setCreationPending(false);
        }

        return;
      }

      if (result.status === 200 && result.data.version > 1) {
        identify(result.data);
        reportProblem({
          type: "about:blank",
          title: "Save conflict",
          status: 409,
          code: "version_conflict",
          detail:
            "The recovered draft changed in another tab. Copy your edits or reload its saved version.",
        });

        return;
      }

      accept(result.data, attempt.content);

      if (result.status === 200 && !same(snapshot, attempt.content)) {
        const updated = await updatePlayground(
          result.data.id,
          { ...snapshot, version: 1 },
          accountId,
        );

        if (!active.current || run !== operation.current) return;

        if (updated.ok) accept(updated.data, snapshot);
        else reportProblem(updated.problem);
      }
    } finally {
      if (active.current && run === operation.current) {
        pending.current = false;
        setActivity(null);
      }
    }
  }

  /** Changes visibility without replacing local edits made during the request. */
  async function changePublication(publish: boolean) {
    if (
      !saved ||
      pending.current ||
      saveBlocked ||
      !isLoaded ||
      userId !== accountId ||
      conflicted ||
      (publish && dirty)
    )
      return;

    if (publish && !validatePublication()) return;

    // Reserve the tab during the click so asynchronous publication is not popup-blocked.
    const publicTab = publish ? window.open("about:blank", "_blank") : null;

    if (publicTab) publicTab.opener = null;

    let opened = false;
    pending.current = true;
    setActivity("saving");
    setProblemTitle(publish ? "Publish failed" : "Unpublish failed");
    setProblem(null);
    const run = ++operation.current;

    try {
      const result = await setPublication(
        saved.id,
        saved.version,
        publish,
        accountId,
      );

      if (!active.current || run !== operation.current) return;

      if (result.ok) {
        setSaved(result.data);

        if (publicTab) {
          publicTab.location.replace(`/playgrounds/${result.data.id}`);
          opened = true;
        }
      } else if (publish) reportPublicationProblem(result.problem, true);
      else reportProblem(result.problem);
    } finally {
      if (publicTab && !opened) publicTab.close();

      if (active.current && run === operation.current) {
        pending.current = false;
        setActivity(null);
      }
    }
  }

  /** Replaces local edits only after confirmation and a successful reload. */
  async function reload() {
    if (
      !saved ||
      pending.current ||
      !(await confirm(
        "Discard local edits and reload the saved version? Copy anything you want to keep first.",
      ))
    )
      return;

    if (pending.current || !active.current) return;

    pending.current = true;
    setActivity("saving");
    const run = ++operation.current;
    setProblemTitle("Reload failed");

    const result = await getPlayground(saved.id);

    if (!active.current || run !== operation.current) return;

    if (result.ok) {
      const content = contentOf(result.data);
      latest.current = content;
      setValues(content);
      setArgumentEntry("");
      setSaved(result.data);
      setProblem(null);
      setConflicted(false);
    } else setProblem(result.problem);

    pending.current = false;
    setActivity(null);
  }

  /** Deletes the saved version after confirmation, retaining local edits on failure. */
  async function remove(unappliedEdits: boolean) {
    if (!canDelete || pending.current) return false;

    if (
      !(await confirm(
        `Permanently delete this playground?${dirty || unappliedEdits ? " Unsaved edits will also be discarded." : ""}${saved?.status === "PUBLISHED" ? " Its public link will stop working." : ""}`,
        { actionLabel: "Delete", actionVariant: "destructive" },
      ))
    )
      return false;

    if (!active.current || pending.current || !saved) return false;

    setDeleteError(null);
    setActivity("deleting");
    pending.current = true;
    const run = ++operation.current;
    const result = await deletePlayground(saved.id, saved.version);

    if (!active.current || run !== operation.current) return false;

    pending.current = false;
    setActivity(null);

    if (!result.ok) {
      setDeleteError(result.problem.detail);
      reportProblem(result.problem);
    }

    return result.ok;
  }

  const canDelete =
    Boolean(saved) && !busy && !deleting && !accountChanged && !conflicted;

  const canSave =
    initialized &&
    !busy &&
    !deleting &&
    !saveBlocked &&
    dirty &&
    isLoaded &&
    !accountChanged &&
    !conflicted;

  const argumentValues = parseArguments(values.arguments);
  const argumentText =
    argumentEntry !== ""
      ? formatArguments([...argumentValues, argumentEntry])
      : values.arguments;

  return {
    confirmation,
    confirming,
    initialized,
    languageChangeBlocked: busy || deleting || conflicted || creationPending,
    values,
    setField,
    argumentEntry,
    argumentText,
    setArgumentEntry,
    argumentValues,
    argumentBytes: new TextEncoder().encode(argumentText).length,
    addArgument,
    removeArgument,
    applyMetadata,
    saved,
    dirty,
    busy,
    problem,
    problemTitle,
    conflicted,
    save,
    reload,
    accountChanged,
    canSave,
    canDelete,
    changePublication,
    validatePublication,
    canChangePublication:
      Boolean(saved) &&
      !busy &&
      !deleting &&
      !saveBlocked &&
      isLoaded &&
      userId === accountId &&
      !conflicted,
    deleting,
    deleteError,
    remove,
  };
}
