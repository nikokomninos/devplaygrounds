import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import MetadataDialog from "@/components/Playgrounds/MetadataDialog";

test("metadata applies locally with normalized tags and rejects invalid additions", async () => {
  const apply = vi.fn();
  render(
    <MetadataDialog
      initial={{ title: "", description: "", tags: [] }}
      onApply={apply}
      onClose={() => {}}
      onDirtyChange={() => {}}
    />,
  );

  await userEvent.type(screen.getByLabelText("Title"), " Example ");
  await userEvent.type(
    screen.getByLabelText("Add tag"),
    "Binary Search{Enter}",
  );

  expect(
    screen.getByRole("button", { name: "Remove tag binary_search" }),
  ).toBeVisible();

  await userEvent.type(screen.getByLabelText("Add tag"), "bad!");
  await userEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("2–30");
  await userEvent.clear(screen.getByLabelText("Add tag"));
  await userEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(apply).toHaveBeenCalledWith({
    title: "Example",
    description: "",
    tags: ["binary_search"],
  });
});

test("dirty dismissal asks, Cancel discards explicitly, and empty Backspace retains tags", async () => {
  const close = vi.fn();
  const dirty = vi.fn();
  render(
    <MetadataDialog
      initial={{ title: "Original", description: "", tags: ["cpp"] }}
      onApply={() => {}}
      onClose={close}
      onDirtyChange={dirty}
    />,
  );

  await userEvent.type(screen.getByLabelText("Title"), " changed");
  await waitFor(() => expect(dirty).toHaveBeenLastCalledWith(true));
  await userEvent.click(screen.getByLabelText("Add tag"));
  await userEvent.keyboard("{Backspace}");
  expect(screen.getByRole("button", { name: "Remove tag cpp" })).toBeVisible();
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("alertdialog")).toHaveTextContent(
    "Discard unapplied",
  );

  expect(close).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(close).toHaveBeenCalledOnce();
});

test("normalized duplicates preserve the tag limit and Apply includes pending valid input", async () => {
  const apply = vi.fn();
  render(
    <MetadataDialog
      initial={{
        title: "",
        description: "",
        tags: ["aa", "bb", "cc", "dd", "ee"],
      }}
      onApply={apply}
      onClose={() => {}}
      onDirtyChange={() => {}}
    />,
  );

  await userEvent.type(screen.getByLabelText("Add tag"), " AA {Enter}");
  expect(screen.getAllByRole("button", { name: /Remove tag/ })).toHaveLength(5);
  await userEvent.type(screen.getByLabelText("Add tag"), "ff{Enter}");
  expect(screen.getByRole("alert")).toHaveTextContent("five");
  await userEvent.click(screen.getByRole("button", { name: "Remove tag ee" }));
  await userEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(apply).toHaveBeenCalledWith({
    title: "",
    description: "",
    tags: ["aa", "bb", "cc", "dd", "ff"],
  });
});

test("formatted metadata previews inline code while keeping other markup literal", async () => {
  render(
    <MetadataDialog
      initial={{
        title: "Learn `int` <b>plain</b>",
        description: "Use `float`",
        tags: [],
      }}
      onApply={() => {}}
      onClose={() => {}}
      onDirtyChange={() => {}}
    />,
  );

  expect(
    screen.queryByText("int", { selector: "code" }),
  ).not.toBeInTheDocument();

  await userEvent.type(screen.getByLabelText("Title", { exact: true }), "!");
  await userEvent.click(screen.getByRole("button", { name: "Preview title" }));
  await waitFor(() =>
    expect(screen.getByText("int", { selector: "code" })).toBeVisible(),
  );

  expect(screen.getByText("float", { selector: "code" })).toBeVisible();
  expect(
    screen.queryByRole("textbox", { name: "Title" }),
  ).not.toBeInTheDocument();

  expect(
    screen.queryByRole("textbox", { name: "Description" }),
  ).not.toBeInTheDocument();

  expect(document.querySelector("b")).toBeNull();
  await userEvent.click(
    screen.getByRole("button", { name: "Edit description" }),
  );

  await waitFor(() =>
    expect(screen.getByLabelText("Title", { exact: true })).toHaveValue(
      "Learn `int` <b>plain</b>!",
    ),
  );

  expect(screen.getByLabelText("Description", { exact: true })).toHaveValue(
    "Use `float`",
  );
});
