import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
const { load, setTheme } = vi.hoisted(() => ({
  load: vi.fn(),
  setTheme: vi.fn(),
}));

vi.mock("@/lib/load-editor-theme", () => ({ loadEditorTheme: load }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "dark" }) }));
vi.mock("@monaco-editor/react", () => ({
  default: () => null,
  loader: { config: vi.fn() },
}));

vi.mock("monaco-editor", () => ({
  editor: { defineTheme: vi.fn(), setTheme },
}));

import CodeEditor from "@/components/Playgrounds/CodeEditor";
import EditorSettings from "@/components/Playgrounds/EditorSettings";
beforeEach(() => {
  localStorage.clear();
  load.mockReset();
});

async function mount() {
  render(
    <>
      <CodeEditor value="int main(){}" onChange={() => {}} onSave={() => {}} />
      <EditorSettings />
    </>,
  );

  await userEvent.click(
    screen.getByRole("button", { name: "Editor settings" }),
  );
}

test("failed theme loading can be retried without replacing content", async () => {
  load.mockRejectedValueOnce(Error("offline")).mockResolvedValueOnce("vague");
  await mount();
  await userEvent.selectOptions(screen.getByLabelText("Editor theme"), "vague");
  await userEvent.click(
    screen.getByRole("button", { name: "Close Editor settings" }),
  );

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );

  await screen.findByText(/Theme could not load/);
  await userEvent.click(screen.getByRole("button", { name: "Retry theme" }));
  await waitFor(() => expect(setTheme).toHaveBeenCalledWith("vague"));
});

test("late theme results cannot override a newer selection", async () => {
  let finish!: (value: string) => void;
  load
    .mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce("dracula");

  await mount();
  await userEvent.selectOptions(screen.getByLabelText("Editor theme"), "vague");
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  await userEvent.selectOptions(
    screen.getByLabelText("Editor theme"),
    "dracula",
  );

  await waitFor(() => expect(setTheme).toHaveBeenCalledWith("dracula"));
  await act(async () => finish("vague"));
  expect(setTheme).not.toHaveBeenCalledWith("vague");
});
