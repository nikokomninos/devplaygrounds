import { expect, test } from "vitest";
import {
  contentErrors,
  metadataErrors,
  normalizeTags,
} from "@/lib/playgrounds";
import { playground } from "../fixtures/playgrounds";

test("metadata limits count Unicode characters, not UTF-16 code units", () => {
  const metadata = {
    title: "😀".repeat(120),
    description: "😀".repeat(500),
    tags: [],
  };

  expect(metadataErrors(metadata)).toEqual({});
  expect(
    metadataErrors({
      ...metadata,
      title: metadata.title + "x",
      description: metadata.description + "x",
    }),
  ).toEqual({
    title: "Use at most 120 characters.",
    description: "Use at most 500 characters.",
  });
});

test("normalized duplicates do not consume the tag limit", () => {
  const tags = ["ee", "dd", "cc", "bb", "aa", " AA "];
  expect(normalizeTags(tags)).toEqual(["aa", "bb", "cc", "dd", "ee"]);
  expect(metadataErrors({ title: "", description: "", tags })).toEqual({});
  expect(
    metadataErrors({ title: "", description: "", tags: [...tags, "ff"] }).tags,
  ).toMatch(/five/);
});

test("publication content reports all invalid fields without changing validation limits", () => {
  const content = {
    ...playground,
    title: "x".repeat(121),
    description: "x".repeat(501),
    markdown: "x".repeat(50_001),
    source: "😀".repeat(16_385),
    tags: ["bad!"],
    arguments: "arg ".repeat(65),
  };

  expect(contentErrors(content, true)).toEqual({
    title: "Use at most 120 characters.",
    description: "Use at most 500 characters.",
    markdown: "Use at most 50,000 characters.",
    source: "Use at most 65,536 UTF-8 bytes.",
    tags: "Use up to five distinct tags of 2–30 letters, digits, underscores, or hyphens.",
    arguments: "Use at most 64 arguments.",
  });
  expect(
    contentErrors({
      ...playground,
      title: "",
      description: "",
      source: "",
      markdown: "",
    }),
  ).toEqual({});
});
