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
