import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { formatArguments, parseArguments } from "@/lib/arguments";

interface ArgumentExamples {
  valid: { text: string; argv: string[] }[];
  invalid: { text: string; error: string }[];
}

const examples: ArgumentExamples = JSON.parse(
  readFileSync(
    resolve(process.cwd(), "../tests/fixtures/arguments.json"),
    "utf8",
  ),
);

test.each(examples.valid)(
  "parses $text into its exact argument array",
  ({ text, argv }) => {
    expect(parseArguments(text)).toEqual(argv);
    expect(parseArguments(formatArguments(argv))).toEqual(argv);
  },
);

test.each(examples.invalid)(
  "rejects $text with its contract error",
  ({ text, error }) => {
    expect(() => parseArguments(text)).toThrow(error);
  },
);

test("UTF-8 byte limit accepts the boundary and rejects overflow", () => {
  const text = "😀".repeat(1024);
  expect(parseArguments(text)).toEqual([text]);
  expect(() => parseArguments(text + "😀")).toThrow(
    "Use at most 4,096 UTF-8 bytes.",
  );
});

test("argument count includes empty quoted arguments", () => {
  expect(parseArguments("'' ".repeat(64))).toEqual(Array(64).fill(""));
  expect(() => parseArguments("'' ".repeat(65))).toThrow(
    "Use at most 64 arguments.",
  );
});
