import { render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
// @ts-expect-error Monaco's JS color validator has no public TypeScript declaration.
import { ColorMap } from "monaco-editor/editor/common/languages/supports/tokenization.js";
import Editor from "@monaco-editor/react";
import CodeEditor from "@/components/Playgrounds/CodeEditor";

const theme = vi.hoisted(() => ({ resolvedTheme: "dark" }));
vi.mock("next-themes", () => ({ useTheme: () => theme }));
vi.mock("@monaco-editor/react", () => ({
  default: vi.fn(() => null),
  loader: { config: vi.fn() },
}));

vi.mock("monaco-editor", () => ({
  editor: { defineTheme: vi.fn(), setTheme: vi.fn() },
}));

import * as monaco from "monaco-editor";

test("dark to light to dark accepts optimized shorthand colors without crashing the editor", async () => {
  vi.mocked(monaco.editor.defineTheme).mockImplementation((_name, data) => {
    const colors = new ColorMap();

    for (const color of Object.values(data.colors)) colors.getId(color);
  });

  function palette(background: string, foreground: string) {
    document.documentElement.style.setProperty("--card", background);
    document.documentElement.style.setProperty("--card-foreground", foreground);
    document.documentElement.style.setProperty(
      "--muted-foreground",
      background === "#fff" ? "#888" : "#8a8a8a",
    );
  }

  try {
    palette("#1c1c1c", "#f2f2f2");
    const view = render(
      <CodeEditor
        value="int main() {}"
        onChange={() => {}}
        onSave={() => {}}
      />,
    );

    await waitFor(() =>
      expect(monaco.editor.defineTheme).toHaveBeenCalledTimes(1),
    );

    theme.resolvedTheme = "light";
    palette("#fff", "#242424");
    view.rerender(
      <CodeEditor
        value="int main() {}"
        onChange={() => {}}
        onSave={() => {}}
      />,
    );

    await waitFor(() =>
      expect(monaco.editor.defineTheme).toHaveBeenCalledTimes(2),
    );

    theme.resolvedTheme = "dark";
    palette("#1c1c1c", "#f2f2f2");
    view.rerender(
      <CodeEditor
        value="int main() {}"
        onChange={() => {}}
        onSave={() => {}}
      />,
    );

    await waitFor(() =>
      expect(monaco.editor.defineTheme).toHaveBeenCalledTimes(3),
    );

    expect(screen.queryByText(/Tab moves focus:/)).not.toBeInTheDocument();
    expect(monaco.editor.defineTheme).toHaveBeenNthCalledWith(
      2,
      "playground",
      expect.objectContaining({
        base: "vs",
        colors: expect.objectContaining({
          "editor.background": "#ffffff",
          "editorLineNumber.foreground": "#888888",
        }),
      }),
    );

    expect(monaco.editor.defineTheme).toHaveBeenLastCalledWith(
      "playground",
      expect.objectContaining({ base: "vs-dark" }),
    );
  } finally {
    for (const token of ["--card", "--card-foreground", "--muted-foreground"])
      document.documentElement.style.removeProperty(token);
  }
});

test("the app theme is installed before Monaco creates its first visible editor", () => {
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn(() => 0),
  );

  document.documentElement.style.setProperty("--card", "#1c1c1c");
  document.documentElement.style.setProperty("--card-foreground", "#f2f2f2");
  document.documentElement.style.setProperty("--muted-foreground", "#8a8a8a");

  try {
    render(
      <CodeEditor
        value="int main() {}"
        onChange={() => {}}
        onSave={() => {}}
      />,
    );

    const beforeMount = vi.mocked(Editor).mock.calls.at(-1)?.[0].beforeMount;
    expect(beforeMount).toBeTypeOf("function");
    beforeMount?.(monaco);
    expect(monaco.editor.defineTheme).toHaveBeenCalledWith(
      "playground",
      expect.objectContaining({
        base: "vs-dark",
        colors: expect.objectContaining({ "editor.background": "#1c1c1c" }),
      }),
    );

    expect(monaco.editor.setTheme).toHaveBeenCalledWith("playground");
  } finally {
    for (const token of ["--card", "--card-foreground", "--muted-foreground"])
      document.documentElement.style.removeProperty(token);
  }
});
