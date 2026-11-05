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
beforeEach(() => localStorage.clear());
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
  expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual({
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
