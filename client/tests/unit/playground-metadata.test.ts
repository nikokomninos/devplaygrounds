import { expect, test } from "vitest";
import { metadataErrors, normalizeTags } from "@/lib/playgrounds";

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
