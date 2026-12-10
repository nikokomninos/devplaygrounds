import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import Editor, { type EditorProps } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import CodeEditor from "@/components/Playgrounds/CodeEditor";
import CodeEditorSkeleton from "@/components/Playgrounds/CodeEditorSkeleton";

vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "dark" }) }));
vi.mock("@monaco-editor/react", () => ({
  default: vi.fn((props: EditorProps) => (
    <textarea
      aria-label={props.options?.ariaLabel}
      value={props.value}
      readOnly
    />
  )),
  loader: { config: vi.fn() },
}));
vi.mock("monaco-editor", () => ({
  editor: { defineTheme: vi.fn(), setTheme: vi.fn() },
  KeyMod: { CtrlCmd: 1 },
  KeyCode: { KeyS: 2 },
}));

beforeEach(() => localStorage.clear());

test("import fallback announces loading and hides decorative gutter and code lines", () => {
  render(<CodeEditorSkeleton />);

  const status = screen.getByRole("status", { name: "Loading code editor" });
  expect(status).toHaveTextContent("Loading code editor");
  expect(status.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});

test("initialization keeps the skeleton until Monaco mounts, then preserves source and save behavior", async () => {
  const onSave = vi.fn();
  render(
    <CodeEditor value="int main() {}" onChange={() => {}} onSave={onSave} />,
  );

  expect(
    screen.getByRole("status", { name: "Loading code editor" }),
  ).toBeVisible();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  const props = vi.mocked(Editor).mock.calls.at(-1)![0];
  expect(props.loading).toBeNull();
  const addAction = vi.fn();
  const updateOptions = vi.fn();
  const instance = {
    addAction,
    getModel: () => ({ updateOptions }),
  } as unknown as monaco.editor.IStandaloneCodeEditor;

  act(() => props.onMount?.(instance, monaco));

  expect(
    screen.queryByRole("status", { name: "Loading code editor" }),
  ).not.toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.getByRole("textbox", { name: "C++ source code" }),
    ).toBeVisible(),
  );
  expect(screen.getByRole("textbox")).toHaveValue("int main() {}");
  expect(updateOptions).toHaveBeenCalledWith(
    expect.objectContaining({ tabSize: 4, insertSpaces: true }),
  );
  addAction.mock.calls[0][0].run();
  expect(onSave).toHaveBeenCalledOnce();
});
