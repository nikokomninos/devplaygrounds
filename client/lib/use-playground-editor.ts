"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import type {
  ApiProblem,
  FieldErrors,
  Playground,
  PlaygroundContent,
} from "./playgrounds";
import {
  createPlayground,
  getPlayground,
  updatePlayground,
} from "./playground-api";

export const starterContent: PlaygroundContent = {
  title: "",
  description: "",
  language: "cpp",
  markdown: "",
  stdin: "",
  tags: [],
  source:
    '#include <iostream>\n\nint main() {\n    std::cout << "Hello, world!\\n";\n}\n',
};

function contentOf(value: PlaygroundContent): PlaygroundContent {
  return {
    title: value.title,
    description: value.description,
    language: value.language,
    markdown: value.markdown,
    source: value.source,
    stdin: value.stdin,
    tags: value.tags,
  };
}
const same = (first: unknown, second: unknown) =>
  JSON.stringify(first) === JSON.stringify(second);

export function usePlaygroundEditor(
  initial: Playground | null,
  accountId: string,
) {
  const { isLoaded, userId } = useAuth();
  const [values, setValues] = useState(() =>
    contentOf(initial ?? starterContent),
  );
  const latest = useRef(values);
  const [saved, setSaved] = useState(initial);
  const [tagsText, setTagsText] = useState(values.tags.join(", "));
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const active = useRef(false);
  const operation = useRef(0);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      operation.current += 1;
      saving.current = false;
      setBusy(false);
    };
  }, []);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const [conflicted, setConflicted] = useState(false);
  function reportProblem(value: ApiProblem) {
    setProblem(value);
    if (value.code === "version_conflict") setConflicted(true);
  }
  const creation = useRef<{
    requestId: string;
    content: PlaygroundContent;
  } | null>(null);
  const dirty = saved === null || !same(values, contentOf(saved));
  const accountChanged = isLoaded && Boolean(userId) && userId !== accountId;

  function setField<K extends keyof PlaygroundContent>(
    field: K,
    value: PlaygroundContent[K],
  ) {
    latest.current = { ...latest.current, [field]: value };
    setValues(latest.current);
  }
  function setTags(text: string) {
    setTagsText(text);
    setField(
      "tags",
      text
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    );
  }
  function identify(record: Playground) {
    setSaved(record);
    const path = `/playgrounds/${record.id}/edit`;
    if (window.location.pathname === "/playgrounds/new")
      window.history.replaceState(null, "", path);
  }
  function accept(record: Playground, snapshot: PlaygroundContent) {
    identify(record);
    const current = latest.current;
    const next = { ...current };
    for (const field of Object.keys(snapshot) as (keyof PlaygroundContent)[]) {
      if (field === "tags") {
        if (same(current.tags, snapshot.tags)) {
          next.tags = record.tags;
          setTagsText(record.tags.join(", "));
        }
      } else if (same(current[field], snapshot[field])) {
        // All other editable fields are strings; language is the fixed cpp key.
        Object.assign(next, { [field]: record[field] });
      }
    }
    latest.current = next;
    setValues(next);
  }

  async function save() {
    if (saving.current || !isLoaded || conflicted) return;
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
    const snapshot = contentOf(latest.current);
    const errors: FieldErrors = {};
    if (Array.from(snapshot.title.trim()).length > 120)
      errors.title = "Use at most 120 characters.";
    if (Array.from(snapshot.description.trim()).length > 500)
      errors.description = "Use at most 500 characters.";
    if (Array.from(snapshot.markdown).length > 50_000)
      errors.markdown = "Use at most 50,000 characters.";
    for (const [field, limit] of [
      ["source", 65_536],
      ["stdin", 16_384],
    ] as const) {
      if (new TextEncoder().encode(snapshot[field]).length > limit)
        errors[field] = `Use at most ${limit.toLocaleString()} UTF-8 bytes.`;
    }
    const tags = [
      ...new Set(
        snapshot.tags.map((tag) =>
          tag.trim().toLowerCase().replace(/\s+/g, "_"),
        ),
      ),
    ];
    if (tags.length > 5 || tags.some((tag) => !/^[a-z0-9_-]{2,30}$/.test(tag)))
      errors.tags =
        "Use up to five distinct tags of 2–30 letters, digits, underscores, or hyphens.";
    if (Object.keys(errors).length) {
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
    saving.current = true;
    const run = ++operation.current;
    setBusy(true);
    setProblem(null);
    try {
      if (saved) {
        const result = await updatePlayground(
          saved.id,
          { ...snapshot, version: saved.version },
          accountId,
        );
        if (!active.current || run !== operation.current) return;
        if (result.ok) accept(result.data, snapshot);
        else reportProblem(result.problem);
        return;
      }
      creation.current ??= {
        requestId: crypto.randomUUID(),
        content: snapshot,
      };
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
        )
          creation.current = null;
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
        saving.current = false;
        setBusy(false);
      }
    }
  }

  async function reload() {
    if (
      !saved ||
      busy ||
      !window.confirm(
        "Discard local edits and reload the saved version? Copy anything you want to keep first.",
      )
    )
      return;
    setBusy(true);
    const run = ++operation.current;
    const result = await getPlayground(saved.id);
    if (!active.current || run !== operation.current) return;
    if (result.ok) {
      const content = contentOf(result.data);
      latest.current = content;
      setValues(content);
      setTagsText(content.tags.join(", "));
      setSaved(result.data);
      setProblem(null);
      setConflicted(false);
    } else setProblem(result.problem);
    setBusy(false);
  }

  return {
    values,
    tagsText,
    setField,
    setTags,
    saved,
    dirty,
    busy,
    problem,
    setProblem: reportProblem,
    conflicted,
    save,
    reload,
    isLoaded,
    accountChanged,
  };
}
