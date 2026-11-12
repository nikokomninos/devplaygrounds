import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import EditorSettings from "@/components/Playgrounds/EditorSettings";

const storageKey = "devplaygrounds.editor-preferences";
beforeEach(() => {
  localStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
});

async function open() {
  await userEvent.click(
    screen.getByRole("button", { name: "Editor settings" }),
  );
}

test("preferences persist across editors and reset without sending playground requests", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const view = render(<EditorSettings />);
  await open();
  await userEvent.selectOptions(screen.getByLabelText("Font size"), "20");
  await userEvent.click(screen.getByLabelText("Word wrap"));
  await userEvent.click(screen.getByLabelText("Vim mode"));
  expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({
    fontSize: 20,
    wordWrap: true,
    vim: true,
  });

  view.unmount();
  render(<EditorSettings />);
  await open();
  expect(screen.getByLabelText("Font size")).toHaveValue("20");
  expect(screen.getByLabelText("Vim mode")).toBeChecked();
  await userEvent.click(
    screen.getByRole("button", { name: "Restore defaults" }),
  );

  expect(screen.getByLabelText("Font size")).toHaveValue("13");
  expect(screen.getByLabelText("Vim mode")).not.toBeChecked();
  expect(screen.getByLabelText("Word wrap")).not.toBeChecked();
  expect(fetch).not.toHaveBeenCalled();
});

test.each([
  "invalid",
  JSON.stringify({ fontSize: 500, wordWrap: true, vim: true }),
])("invalid stored preferences use safe defaults: %s", async (raw) => {
  localStorage.setItem(storageKey, raw);
  render(<EditorSettings />);
  await open();
  expect(screen.getByLabelText("Font size")).toHaveValue("13");
  expect(screen.getByLabelText("Vim mode")).not.toBeChecked();
});

test("another tab's preference changes update the open settings", async () => {
  render(<EditorSettings />);
  await open();
  act(() => {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ fontSize: 22, wordWrap: true, vim: false }),
    );

    window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));
  });

  expect(screen.getByLabelText("Font size")).toHaveValue("22");
  expect(screen.getByLabelText("Word wrap")).toBeChecked();
});

test("unavailable storage reads use defaults and leave settings usable", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });

  render(<EditorSettings />);
  await open();
  expect(screen.getByLabelText("Font size")).toHaveValue("13");
  await userEvent.click(screen.getByLabelText("Word wrap"));
  expect(screen.getByLabelText("Word wrap")).toBeChecked();
});

test("blocked writes still apply preferences immediately", async () => {
  localStorage.setItem(
    storageKey,
    JSON.stringify({ fontSize: 14, wordWrap: false, vim: false }),
  );

  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });

  render(<EditorSettings />);
  await open();
  fireEvent.change(screen.getByLabelText("Font size"), {
    target: { value: "24" },
  });

  await waitFor(() =>
    expect(screen.getByLabelText("Font size")).toHaveValue("24"),
  );
});

test("old preferences gain new defaults without losing existing choices", async () => {
  localStorage.setItem(
    storageKey,
    JSON.stringify({ fontSize: 17, wordWrap: true, vim: false }),
  );

  render(<EditorSettings />);
  act(() =>
    window.dispatchEvent(new StorageEvent("storage", { key: storageKey })),
  );

  await open();
  expect(screen.getByLabelText("Font size")).toHaveValue("17");
  expect(screen.getByLabelText("Word wrap")).toBeChecked();
  expect(screen.getByLabelText("Line numbers")).toBeChecked();
  expect(screen.getByLabelText("Minimap")).not.toBeChecked();
  expect(screen.getByLabelText("Indent width")).toHaveValue("4");
  expect(screen.getByLabelText("Editor theme")).toHaveValue("follow-app");
  await userEvent.selectOptions(screen.getByLabelText("Indent width"), "8");
  expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({
    fontSize: 17,
    wordWrap: true,
    tabSize: 8,
  });
});

test("relative line numbers are available only with line numbers enabled and persist", async () => {
  const view = render(<EditorSettings />);
  act(() =>
    window.dispatchEvent(new StorageEvent("storage", { key: storageKey })),
  );

  await open();
  expect(screen.getByLabelText("Relative line numbers")).not.toBeChecked();
  await userEvent.click(screen.getByLabelText("Relative line numbers"));
  await userEvent.click(screen.getByLabelText("Line numbers", { exact: true }));
  expect(
    screen.queryByLabelText("Relative line numbers"),
  ).not.toBeInTheDocument();

  await userEvent.click(screen.getByLabelText("Line numbers", { exact: true }));
  expect(screen.getByLabelText("Relative line numbers")).toBeChecked();
  view.unmount();
  render(<EditorSettings />);
  await open();
  expect(screen.getByLabelText("Relative line numbers")).toBeChecked();
  await userEvent.click(
    screen.getByRole("button", { name: "Restore defaults" }),
  );

  expect(screen.getByLabelText("Relative line numbers")).not.toBeChecked();
});
