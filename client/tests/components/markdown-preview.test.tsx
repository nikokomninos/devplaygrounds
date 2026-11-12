import { renderToString } from "react-dom/server";
import { expect, test, vi } from "vitest";
import MarkdownPreview from "@/components/Playgrounds/MarkdownPreview";

test("relative Markdown links remain unchanged during server rendering and hydration", () => {
  const html = renderToString(
    <MarkdownPreview value="[source](concepts.cpp) [section](#example) [unsafe](javascript:alert)" />,
  );

  expect(html).toContain('href="concepts.cpp"');
  expect(html).toContain('href="#example"');
  expect(html).not.toContain('href="javascript:');

  vi.stubGlobal("window", undefined);

  try {
    expect(
      renderToString(
        <MarkdownPreview value="[source](concepts.cpp) [section](#example) [unsafe](javascript:alert)" />,
      ),
    ).toBe(html);
  } finally {
    vi.unstubAllGlobals();
  }
});
