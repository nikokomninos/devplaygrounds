import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import SourcePreview from "@/components/Playgrounds/SourcePreview";
test("C++ previews highlight tokens and escape markup from source", () => {
  const { container } = render(
    <pre>
      <SourcePreview
        source={"int main() { return 0; } // <img src=x onerror=alert(1)>"}
      />
    </pre>,
  );

  expect(screen.getByText("int")).toHaveClass("hljs-type");
  expect(container.querySelector("img")).toBeNull();
  expect(container).toHaveTextContent("<img src=x onerror=alert(1)>");
});

test("documentation highlights C++ but leaves other fenced languages plain", async () => {
  const { default: MarkdownPreview } =
    await import("@/components/Playgrounds/MarkdownPreview");

  const { container } = render(
    <MarkdownPreview
      value={"```cpp\nint main() {}\n```\n\n```python\nprint(1)\n```"}
    />,
  );

  expect(container.querySelector(".hljs-type")).toHaveTextContent("int");
  expect(container.querySelector(".language-python .hljs-keyword")).toBeNull();
});

test("empty fenced documentation stays empty", async () => {
  const { default: MarkdownPreview } =
    await import("@/components/Playgrounds/MarkdownPreview");

  const { container } = render(<MarkdownPreview value={"```cpp\n```"} />);
  expect(container.querySelector("pre")?.textContent).toBe("");
  expect(container).not.toHaveTextContent("// Empty source");
});
