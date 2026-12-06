import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import PlaygroundReader from "@/components/Playgrounds/PlaygroundReader";
import { playground } from "../fixtures/playgrounds";

vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ userId: null }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ bfcacheId: "first" }),
}));

interface EditorBoundaryProps {
  value: string;
  onChange: (value: string) => void;
}

vi.mock("next/dynamic", () => ({
  default: () =>
    function EditorBoundary({ value, onChange }: EditorBoundaryProps) {
      return (
        <textarea
          aria-label="C++ source code"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    },
}));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

function mount(args = "") {
  return render(
    <PlaygroundReader
      playground={{
        ...playground,
        arguments: args,
        author: { username: "author", display_name: "Author" },
      }}
      isAuthor={false}
    />,
  );
}

async function closeArguments() {
  if (screen.queryByRole("dialog", { name: "Arguments" })) {
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Arguments" }),
      ).not.toBeInTheDocument(),
    );
  }
}

test("Reset needs changes and explicit confirmation, then restores code and editor focus", async () => {
  mount();
  const reset = screen.getByRole("button", { name: "Reset" });
  const editor = screen.getByRole("textbox", { name: "C++ source code" });

  expect(reset).toBeDisabled();
  fireEvent.change(editor, { target: { value: "// experiment" } });
  await closeArguments();
  await userEvent.click(reset);

  await waitFor(() =>
    expect(
      screen.getByRole("dialog", { name: "Reset playground?" }),
    ).toBeVisible(),
  );
  expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  expect(editor).toHaveValue("// experiment");
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );

  expect(editor).toHaveValue("// experiment");
  expect(reset).toHaveFocus();
  await closeArguments();
  await userEvent.click(reset);
  await userEvent.click(
    screen.getByRole("button", { name: "Reset playground" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );

  expect(editor).toHaveValue(playground.source);
  expect(reset).toBeDisabled();
  expect(editor).toHaveFocus();
});

test.each(["Escape", "close icon", "outside click"])(
  "%s cancels Reset and preserves code, arguments, and pending text",
  async (dismissal) => {
    mount("saved");
    const editor = screen.getByRole("textbox", { name: "C++ source code" });
    fireEvent.change(editor, { target: { value: "// keep me" } });
    await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
    const entry = await screen.findByRole("textbox", { name: "Add argument" });
    await userEvent.type(entry, "pending");
    await closeArguments();
    const reset = screen.getByRole("button", { name: "Reset" });
    await userEvent.click(reset);

    if (dismissal === "Escape") await userEvent.keyboard("{Escape}");
    else if (dismissal === "close icon")
      await userEvent.click(
        screen.getByRole("button", { name: "Close Reset playground" }),
      );
    else
      await userEvent.click(
        document.querySelector<HTMLElement>(".fixed.inset-0")!,
      );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(editor).toHaveValue("// keep me");
    expect(reset).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
    expect(
      await screen.findByRole("textbox", { name: "Add argument" }),
    ).toHaveValue("pending");
    expect(
      screen.getByRole("button", { name: "Remove argument 1: saved" }),
    ).toBeInTheDocument();
  },
);

test("Reset compares argument values and order, preserving duplicates and empty arguments", async () => {
  mount("'one' one ''");
  const reset = screen.getByRole("button", { name: "Reset" });
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  let entry = await screen.findByRole("textbox", { name: "Add argument" });
  const add = screen.getByRole("button", { name: "Add argument" });

  // Removing and re-adding the empty value normalizes quoting without changing values.
  await userEvent.click(
    screen.getByRole("button", { name: "Remove argument 3: (empty)" }),
  );
  expect(reset).toBeEnabled();
  await userEvent.click(add);
  expect(reset).toBeDisabled();

  await userEvent.click(
    screen.getByRole("button", { name: "Remove argument 1: one" }),
  );
  expect(reset).toBeEnabled();
  await userEvent.type(entry, "one");
  await userEvent.click(add);
  expect(reset).toBeEnabled();
  await userEvent.type(entry, " ");
  await closeArguments();
  await userEvent.click(reset);
  await userEvent.click(
    screen.getByRole("button", { name: "Reset playground" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );

  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  entry = await screen.findByRole("textbox", { name: "Add argument" });
  expect(entry).toHaveValue("");
  expect(
    screen.getByRole("button", { name: "Remove argument 2: one" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Remove argument 3: (empty)" }),
  ).toBeInTheDocument();
  expect(reset).toBeDisabled();

  await userEvent.type(entry, " ");
  expect(reset).toBeEnabled();
  await userEvent.clear(entry);
  expect(reset).toBeDisabled();
});

test("cancelling keeps argument errors; confirming clears errors and pending input", async () => {
  mount();
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  let entry = await screen.findByRole("textbox", { name: "Add argument" });
  fireEvent.change(entry, { target: { value: "invalid\0argument" } });
  await userEvent.click(screen.getByRole("button", { name: "Add argument" }));
  const error = screen.getByRole("alert").textContent;

  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Reset" }));
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  entry = await screen.findByRole("textbox", { name: "Add argument" });
  expect(entry).toHaveValue("invalid\0argument");
  expect(screen.getByRole("alert")).toHaveTextContent(error!);

  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Reset" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Reset playground" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  entry = await screen.findByRole("textbox", { name: "Add argument" });
  expect(entry).toHaveValue("");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("dismissal focuses the editor if Reset became disabled while open", async () => {
  mount();
  const editor = screen.getByRole("textbox", { name: "C++ source code" });
  fireEvent.change(editor, { target: { value: "// experiment" } });
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Reset" }));
  fireEvent.change(editor, { target: { value: playground.source } });
  await userEvent.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );

  expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
  expect(editor).toHaveFocus();
});

test.each([false, true])(
  "metadata keeps description access and author-only Edit when isAuthor=%s",
  async (isAuthor) => {
    render(
      <PlaygroundReader
        playground={{
          ...playground,
          title: "An `ExampleType` title",
          description: "A `short` description.",
          author: { username: "author", display_name: "Author" },
        }}
        isAuthor={isAuthor}
      />,
    );
    expect(
      screen
        .getByRole("heading", { name: "An ExampleType title" })
        .querySelector("code"),
    ).toHaveTextContent("ExampleType");
    expect(screen.getByRole("link", { name: "Author" })).toHaveAttribute(
      "href",
      "/users/author",
    );

    if (isAuthor)
      expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute(
        "href",
        `/playgrounds/${playground.id}/edit`,
      );
    else
      expect(
        screen.queryByRole("link", { name: "Edit" }),
      ).not.toBeInTheDocument();

    const preview = screen.getByRole("button", {
      name: "Read full description",
    });
    await userEvent.click(preview);
    expect(
      screen.getByRole("dialog", { name: "Description" }),
    ).toHaveTextContent("A short description.");
    await userEvent.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Description" }),
      ).not.toBeInTheDocument(),
    );
    expect(preview).toHaveFocus();
  },
);

test("Run opens argument errors and removing an argument clears the warning", async () => {
  mount(Array.from({ length: 64 }, () => "one").join(" "));
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  fireEvent.change(
    await screen.findByRole("textbox", { name: "Add argument" }),
    { target: { value: "pending" } },
  );
  await closeArguments();
  expect(screen.getByRole("button", { name: "Arguments" })).toHaveTextContent(
    "Arguments (65)",
  );
  await userEvent.click(screen.getByRole("button", { name: /^Run$/ }));
  await screen.findByRole("dialog", { name: "Arguments" });
  expect(screen.getByRole("alert")).toHaveTextContent("64 arguments");
  await closeArguments();
  expect(screen.getByText("Check arguments")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Remove argument 1: one" }),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await closeArguments();
  expect(screen.queryByText("Check arguments")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Arguments" })).toHaveTextContent(
    "Arguments (64)",
  );
});
