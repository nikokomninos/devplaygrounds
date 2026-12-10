import { cpp, LanguagesProvider } from "@/lib/languages";
import {
  act,
  within,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { Activity } from "react";
import PlaygroundEditor from "@/components/Playgrounds/PlaygroundEditor";
import TopNavClient from "@/components/Navigation/TopNavClient";
import NavigationSearch from "@/components/Navigation/NavigationSearch";
import NavigationGuard from "@/components/Common/NavigationGuard";
import { playground } from "../fixtures/playgrounds";
import { parseArguments } from "@/lib/arguments";

const { auth, router } = vi.hoisted(() => ({
  auth: { isLoaded: true, userId: "author" as string | null },
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    bfcacheId: "first",
  },
}));

vi.mock("@clerk/nextjs", () => ({ useAuth: () => auth }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
interface EditorBoundaryProps {
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
}

vi.mock("next/dynamic", () => ({
  default: () =>
    function EditorBoundary({
      value,
      onChange,
      ariaLabel = "C++ source code",
    }: EditorBoundaryProps) {
      return (
        <textarea
          aria-label={ariaLabel}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    },
}));

beforeEach(() => {
  vi.stubGlobal(
    "open",
    vi.fn(() => null),
  );
  auth.userId = "author";
  router.bfcacheId = "first";
  window.history.replaceState(null, "", "/playgrounds/new");
});

function mount(initial: typeof playground | null = playground) {
  return render(
    <NavigationGuard>
      <a href="/dashboard">Dashboard</a>
      <PlaygroundEditor initial={initial} accountId="author" />
    </NavigationGuard>,
  );
}

async function closeProblem() {
  const dialog = screen.queryByRole("dialog", {
    name: /^(Save failed|Save conflict|Reload failed|Sign-in required)$/,
  });

  if (!dialog) return;

  await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
}

async function closeArguments() {
  if (screen.queryByRole("dialog", { name: "Arguments" })) {
    await waitFor(() =>
      expect(
        screen.queryByRole("alertdialog", { hidden: true }),
      ).not.toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Arguments" }),
      ).not.toBeInTheDocument(),
    );
  }
}

test("the terminal can collapse without unmounting its output host", async () => {
  mount();
  const toggle = screen.getByRole("button", { name: /^Terminal$/ });
  const panel = document.getElementById("execution-terminal-panel");
  const host = panel?.querySelector('[aria-label="Execution terminal"]');

  expect(toggle).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(toggle);

  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(panel).toHaveAttribute("aria-hidden", "false");
  await userEvent.click(toggle);

  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(panel).toHaveAttribute("inert");
  expect(panel?.querySelector('[aria-label="Execution terminal"]')).toBe(host);
});

async function openMetadata() {
  await closeProblem();
  await closeArguments();
  if (!screen.queryByRole("dialog"))
    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
}

async function applyMetadata() {
  const select = screen.queryByRole("combobox", {
    name: "Language",
  });
  if (select && select.hasAttribute("data-placeholder")) {
    await userEvent.click(select);
    await userEvent.click(screen.getByRole("option", { name: "C++" }));
  }
  await userEvent.click(await screen.findByRole("button", { name: "Apply" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
}

async function changeTitle(title: string) {
  await openMetadata();
  await userEvent.clear(screen.getByLabelText("Title"));
  await userEvent.type(screen.getByLabelText("Title"), title);
  await applyMetadata();
}

async function cancelMetadata() {
  const language = screen.queryByRole("combobox", { name: "Language" });
  if (language?.hasAttribute("data-placeholder")) {
    await applyMetadata();
    return;
  }
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
}

test("argument chips preserve literal values, order, duplicates, and pending text on Save", async () => {
  const fetch = vi.fn();
  fetch.mockImplementation(async (_url, options) =>
    Response.json({ ...playground, ...JSON.parse(options.body), version: 2 }),
  );

  vi.stubGlobal("fetch", fetch);
  mount();
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  await screen.findByRole("textbox", { name: "Add argument" });
  let input = screen.getByRole("textbox", { name: "Add argument" });

  for (const value of ["--name", "Ada Lovelace", "--name", 'a"b\\c']) {
    fireEvent.change(input, { target: { value } });
    await userEvent.click(screen.getByRole("button", { name: "Add argument" }));
  }

  expect(
    within(screen.getByRole("list", { name: "Arguments" })).getAllByRole(
      "listitem",
    ),
  ).toHaveLength(4);
  await userEvent.click(
    screen.getByRole("button", { name: "Remove argument 3: --name" }),
  );
  fireEvent.change(input, { target: { value: "$HOME" } });
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.getByText("Saved")).toBeVisible());
  expect(
    parseArguments(JSON.parse(fetch.mock.lastCall![1].body).arguments),
  ).toEqual(["--name", "Ada Lovelace", 'a"b\\c', "$HOME"]);
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  input = await screen.findByRole("textbox", { name: "Add argument" });
  expect(input).toHaveValue("");
  expect(screen.queryByText(/Separate arguments with/)).not.toBeInTheDocument();
});

test("argument entry preserves limits and supports explicit empty arguments", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  mount();
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  await screen.findByRole("textbox", { name: "Add argument" });
  await userEvent.click(screen.getByRole("button", { name: "Add argument" }));
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Remove argument 1: (empty)" }),
    ).toBeVisible(),
  );
  const input = screen.getByRole("textbox", { name: "Add argument" });
  fireEvent.change(input, { target: { value: "x".repeat(4096) } });
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(screen.getByText("Use at most 4,096 UTF-8 bytes.")).toBeVisible(),
  );
  expect(input).toHaveValue("x".repeat(4096));
  expect(fetch).not.toHaveBeenCalled();
});

test("argument chips reopen saved quoting and preserve entry typed during a save", async () => {
  let finish!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    ),
  );
  mount({ ...playground, arguments: "'Ada Lovelace' '' --name" });
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  await screen.findByRole("textbox", { name: "Add argument" });
  expect(
    screen.getByRole("button", { name: "Remove argument 1: Ada Lovelace" }),
  ).toBeInTheDocument();
  let input = screen.getByRole("textbox", { name: "Add argument" });
  fireEvent.change(input, { target: { value: "submitted" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input).toHaveValue("");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  input = await screen.findByRole("textbox", { name: "Add argument" });
  fireEvent.change(input, { target: { value: "later" } });
  await act(async () =>
    finish(
      Response.json({
        ...playground,
        arguments: '"Ada Lovelace" "" "--name" "submitted"',
        version: 2,
      }),
    ),
  );
  expect(input).toHaveValue("later");
  await closeArguments();
  expect(screen.getByText("Unsaved changes")).toBeVisible();
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
});

test("pending saves keep fields editable and preserve edits typed after submission", async () => {
  let finish!: (response: Response) => void;
  const fetch = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );

  vi.stubGlobal("fetch", fetch);
  mount();
  await changeTitle("Submitted");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await openMetadata();
  expect(screen.getByLabelText("Title")).toBeEnabled();
  await userEvent.type(screen.getByLabelText("Title"), " later");
  await applyMetadata();
  await act(async () =>
    finish(Response.json({ ...playground, title: "Submitted", version: 2 })),
  );

  expect(
    screen.getByRole("heading", { name: "Submitted later" }),
  ).toBeVisible();

  await closeArguments();
  expect(screen.getByText("Unsaved changes")).toBeVisible();
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
});

test("first save changes the URL without losing newer documentation edits", async () => {
  let finish!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    ),
  );

  mount(null);
  await cancelMetadata();
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await userEvent.type(await documentationEditor(), "Newer text");

  await act(async () =>
    finish(
      Response.json(
        {
          ...playground,
          markdown: "",
          title: "",
          description: "",
          tags: [],
          source:
            '#include <iostream>\n\nint main() {\n    std::cout << "Hello, world!\\n";\n}\n',
        },
        { status: 201 },
      ),
    ),
  );

  expect(window.location.pathname).toBe(`/playgrounds/${playground.id}/edit`);
  expect(await documentationEditor()).toHaveValue("Newer text");

  await closeArguments();
  expect(screen.getByText("Unsaved changes")).toBeVisible();
});

test("conflicts preserve edits and require confirmation before reloading", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(
      Response.json(
        { code: "version_conflict", detail: "Changed in another tab." },
        { status: 409 },
      ),
    );

  vi.stubGlobal("fetch", fetch);
  mount();
  await changeTitle("Binary search local");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Changed in another tab.",
  );

  await closeProblem();
  expect(
    screen.getByRole("heading", { name: "Binary search local" }),
  ).toBeVisible();

  await userEvent.click(
    screen.getByRole("button", { name: "Reload saved version" }),
  );

  expect(fetch).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  fetch.mockResolvedValue(
    Response.json({ ...playground, title: "Server copy", version: 2 }),
  );

  await userEvent.click(
    screen.getByRole("button", { name: "Reload saved version" }),
  );

  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Server copy" })).toBeVisible(),
  );
});

test("retry after a lost create response reuses identity before saving newer content", async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error("lost response"))
    .mockResolvedValueOnce(
      Response.json({
        ...playground,
        title: "Original",
        markdown: "# Original",
        tags: [],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        ...playground,
        title: "Newer",
        markdown: "# Original",
        tags: [],
        version: 2,
      }),
    );

  vi.stubGlobal("fetch", fetch);
  mount(null);
  await changeTitle("Original");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("connection");
  await changeTitle("Newer");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
  const first = JSON.parse(fetch.mock.calls[0][1].body);
  const retry = JSON.parse(fetch.mock.calls[1][1].body);
  expect(retry).toEqual(first);
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toMatchObject({
    title: "Newer",
    version: 1,
  });

  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled(),
  );
});

test("recovering a draft changed in another tab never automatically overwrites it", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ ...playground, version: 2 }));

  vi.stubGlobal("fetch", fetch);
  mount(null);
  await changeTitle("Local work");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "changed in another tab",
  );

  await closeProblem();
  expect(
    screen.getAllByRole("heading", { name: "Local work" })[0],
  ).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  await userEvent.keyboard("{Control>}s{/Control}");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("a late create response cannot rewrite the destination URL after leaving", async () => {
  let finish!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    ),
  );

  const view = mount(null);
  await cancelMetadata();
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  view.unmount();
  window.history.replaceState(null, "", "/dashboard");
  await act(async () => finish(Response.json(playground, { status: 201 })));
  expect(window.location.pathname).toBe("/dashboard");
});

test("a fresh new-playground navigation starts a blank editor rather than a preserved session", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json(playground, { status: 201 })),
  );

  const view = mount(null);
  await changeTitle("First draft");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(window.location.pathname).toContain(playground.id),
  );

  router.bfcacheId = "second";
  window.history.replaceState(null, "", "/playgrounds/new");
  view.rerender(
    <NavigationGuard>
      <PlaygroundEditor initial={null} accountId="author" />
    </NavigationGuard>,
  );

  expect(screen.getByLabelText("Title")).toHaveValue("");
  await cancelMetadata();
  expect(screen.getByRole("heading", { name: "New playground" })).toBeVisible();
});

test("failed conflict reload never unlocks saving over the recovered version", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ...playground, version: 2 }))
    .mockRejectedValueOnce(new Error("offline"));

  vi.stubGlobal("fetch", fetch);
  mount(null);
  await changeTitle("Local work");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await userEvent.click(
    await screen.findByRole("button", { name: "Reload saved version" }),
  );

  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("connection"),
  );

  expect(
    screen.getByRole("dialog", { name: "Reload failed" }),
  ).toHaveTextContent("connection");
  await closeProblem();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Reload saved version" }),
  ).toBeEnabled();

  await userEvent.keyboard("{Control>}s{/Control}");
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("Activity hiding invalidates pending work and does not restore a stuck saving state", async () => {
  let finish!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    ),
  );

  const scene = (mode: "visible" | "hidden") => (
    <NavigationGuard>
      <Activity mode={mode}>
        <PlaygroundEditor initial={null} accountId="author" />
      </Activity>
    </NavigationGuard>
  );

  const view = render(scene("visible"));
  await changeTitle("Local draft");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  view.rerender(scene("hidden"));
  window.history.replaceState(null, "", "/dashboard");
  await act(async () => finish(Response.json(playground, { status: 201 })));
  expect(window.location.pathname).toBe("/dashboard");
  window.history.replaceState(null, "", "/playgrounds/new");
  view.rerender(scene("visible"));
  expect(
    screen.getAllByRole("heading", { name: "Local draft" })[0],
  ).toBeVisible();
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
});

test("expired sessions keep edits and offer sign-in in another tab", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { code: "not_authenticated", detail: "Sign in required." },
          { status: 401 },
        ),
      ),
  );

  mount();
  await changeTitle("Binary search local");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(
    await screen.findByRole("link", { name: "Sign in in another tab" }),
  ).toHaveAttribute("target", "_blank");

  await closeProblem();
  expect(
    screen.getByRole("heading", { name: "Binary search local" }),
  ).toBeVisible();
});

test("switching accounts blocks save and preserves the original editor", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  auth.userId = "different-account";
  mount();
  expect(
    screen.getByRole("dialog", { name: "Sign-in required" }),
  ).toHaveTextContent("original account");
  await changeTitle("Binary search local");
  expect(
    screen.queryByRole("dialog", { name: "Sign-in required" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(fetch).not.toHaveBeenCalled();
});

test("preview keeps code visible, omits images and raw HTML, and blocks unsafe links", async () => {
  mount();
  fireEvent.change(await documentationEditor(), {
    target: {
      value:
        "# Heading\n\n[safe](https://example.com) [unsafe](javascript:alert)\n\n![image](https://example.com/image.png)\n\n<script>alert(1)</script>\n\n| Col |\n| --- |\n| Value |",
    },
  });

  await userEvent.click(screen.getByRole("tab", { name: "Preview" }));
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Heading" })).toBeVisible(),
  );

  expect(screen.getByLabelText("C++ source code")).toBeVisible();
  expect(screen.getByRole("link", { name: "safe" })).toHaveAttribute(
    "rel",
    "noopener noreferrer",
  );

  expect(
    screen.queryByRole("link", { name: "unsafe" }),
  ).not.toBeInTheDocument();

  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(document.querySelector("script")).toBeNull();
  expect(screen.getByRole("table")).toBeVisible();
});

test("dirty work warns before app navigation and registers the browser unload warning", async () => {
  mount();
  await changeTitle("Binary search local");
  await userEvent.click(screen.getByRole("link", { name: "Dashboard" }));
  expect(screen.getByRole("alertdialog")).toHaveTextContent("unsaved changes");
  const event = new Event("beforeunload", { cancelable: true });
  expect(window.dispatchEvent(event)).toBe(false);
});

test("UTF-8 byte limits are validated before sending a save", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  mount();
  fireEvent.change(screen.getByLabelText("C++ source code"), {
    target: { value: "é".repeat(32_769) },
  });

  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Check the fields",
  );

  expect(fetch).not.toHaveBeenCalled();
});

test("server validation allows corrected first-save content and normalization clears dirty state", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json(
        {
          detail: "Check title.",
          code: "validation_error",
          errors: { title: ["Server rule."] },
        },
        { status: 400 },
      ),
    )
    .mockResolvedValueOnce(
      Response.json(
        {
          ...playground,
          title: "Fixed",
          tags: ["binary_search"],
          markdown: "",
        },
        { status: 201 },
      ),
    );

  vi.stubGlobal("fetch", fetch);
  mount(null);
  await changeTitle("Original");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Server rule.")).toBeVisible();
  await openMetadata();
  await userEvent.clear(screen.getByLabelText("Title"));
  await userEvent.type(screen.getByLabelText("Title"), " Fixed ");
  await userEvent.type(
    screen.getByLabelText("Add tag"),
    "Binary Search{Enter}",
  );

  await applyMetadata();
  await userEvent.keyboard("{Control>}s{/Control}");
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
    title: "Fixed",
    tags: ["binary_search"],
  });

  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Fixed" })).toBeVisible(),
  );

  await openMetadata();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Remove tag binary_search" }),
    ).toBeVisible(),
  );
});

test("deletion requires confirmation and leaves for the dashboard only on success", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  mount();
  expect(
    screen.queryByRole("button", { name: "Delete" }),
  ).not.toBeInTheDocument();

  await openMetadata();
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(fetch).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  await userEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Delete",
    }),
  );
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/dashboard"));
});

test.each([
  ["Title", "Description", "# Title\n\nDescription"],
  ["Title", "", "# Title"],
  ["", "Description", "Description"],
  ["", "", ""],
  [
    "*Title* & <b>",
    "[link](url) # heading",
    "# \\*Title\\* \\& \\<b\\>\n\n\\[link\\]\\(url\\) \\# heading",
  ],
])(
  "initial metadata generates literal documentation: %s / %s",
  async (title, description, expected) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    mount(null);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: title },
    });

    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: description },
    });

    await applyMetadata();
    expect(await documentationEditor()).toHaveValue(expected);

    expect(fetch).not.toHaveBeenCalled();
    await changeTitle("Later title");
    expect(await documentationEditor()).toHaveValue(expected);
  },
);

test("typing then clearing documentation prevents generation, including saved drafts", async () => {
  mount(null);
  await cancelMetadata();
  fireEvent.change(await documentationEditor(), {
    target: { value: "authored" },
  });

  fireEvent.change(await documentationEditor(), {
    target: { value: "" },
  });

  await changeTitle("No generation");
  expect(await documentationEditor()).toHaveValue("");
});

test("unapplied dialog edits block shortcuts, warn on unload, and Cancel retains applied content", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  mount();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await openMetadata();
  await userEvent.type(screen.getByLabelText("Title"), " unapplied");
  await userEvent.keyboard("{Control>}s{/Control}");
  expect(fetch).not.toHaveBeenCalled();
  expect(
    window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
  ).toBe(false);

  await cancelMetadata();
  expect(
    screen.getAllByRole("heading", { name: "Binary search" })[0],
  ).toBeVisible();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  await waitFor(() =>
    expect(
      window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
    ).toBe(true),
  );
});

test("saved blank documentation never generates on metadata Apply", async () => {
  mount({ ...playground, markdown: "" });
  await changeTitle("Changed saved title");
  expect(await documentationEditor()).toHaveValue("");
});

test("multiline metadata stays a literal paragraph in the rendered preview", async () => {
  mount(null);
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "before\n\n    literal code" },
  });

  await applyMetadata();
  await userEvent.click(screen.getByRole("tab", { name: "Preview" }));
  await waitFor(() =>
    expect(
      screen.getByText("before literal code", { selector: "p" }),
    ).toBeVisible(),
  );

  expect(
    screen.getByText("before literal code", { selector: "p" }).tagName,
  ).toBe("P");
});

test("first-save responses preserve metadata applied during the request after initialization", async () => {
  let finish!: (response: Response) => void;
  const fetch = vi.fn<typeof window.fetch>(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );

  vi.stubGlobal("fetch", fetch);
  mount(null);
  await cancelMetadata();
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  const submitted = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
  await changeTitle("Applied while saving");
  expect(await documentationEditor()).toHaveValue("");

  await act(async () =>
    finish(Response.json({ ...playground, ...submitted }, { status: 201 })),
  );

  expect(
    screen.getByRole("heading", { name: "Applied while saving" }),
  ).toBeVisible();

  expect(await documentationEditor()).toHaveValue("");

  await closeArguments();
  expect(screen.getByText("Unsaved changes")).toBeVisible();
});

test("editor settings uses an icon after the byte count in the code header", () => {
  mount();
  const settings = screen.getByRole("button", { name: "Editor settings" });
  expect(settings.textContent).toBe("");
  expect(settings.parentElement).toHaveTextContent("65,536 bytes");
  expect(screen.queryByText(/Tab moves focus/)).not.toBeInTheDocument();
});

test("Settings deletion warns about unapplied edits and shows conflicts without losing them", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { code: "version_conflict", detail: "Changed in another tab." },
          { status: 409 },
        ),
      ),
  );

  mount();
  await openMetadata();
  await userEvent.type(screen.getByLabelText("Title"), " unapplied");
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(screen.getByRole("alertdialog")).toHaveTextContent(
    "Unsaved edits will also be discarded",
  );

  await userEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Delete",
    }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(
    within(
      screen.getByRole("dialog", { name: "Playground settings" }),
    ).getByRole("alert"),
  ).toHaveTextContent("Changed in another tab.");

  expect(screen.getByLabelText("Title")).toHaveValue("Binary search unapplied");
  expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
});

test("generated documentation preserves whitespace-only inline code", async () => {
  mount(null);
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "`  `" },
  });

  await applyMetadata();
  expect(await documentationEditor()).toHaveValue("# `  `");
});

test("dirty work guards links outside the React navigation tree", async () => {
  mount();
  await changeTitle("Unsaved external menu edit");
  const link = document.createElement("a");
  link.href = "/dashboard";
  link.textContent = "External menu destination";
  document.body.append(link);

  try {
    await userEvent.click(link);
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "unsaved changes",
    );
  } finally {
    link.remove();
  }
});

test("pending deletion blocks saves and a hidden editor ignores its late response", async () => {
  let finish!: (response: Response) => void;
  const fetch = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );

  vi.stubGlobal("fetch", fetch);
  const scene = (mode: "visible" | "hidden") => (
    <NavigationGuard>
      <Activity mode={mode}>
        <PlaygroundEditor initial={playground} accountId="author" />
      </Activity>
    </NavigationGuard>
  );

  const view = render(scene("visible"));
  await changeTitle("Local edit");
  await openMetadata();
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  await userEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Delete",
    }),
  );
  await cancelMetadata();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  await userEvent.keyboard("{Control>}s{/Control}");
  expect(fetch).toHaveBeenCalledTimes(1);
  router.push.mockClear();
  view.rerender(scene("hidden"));
  await act(async () => finish(new Response(null, { status: 204 })));
  expect(router.push).not.toHaveBeenCalled();
  view.rerender(scene("visible"));
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
});

test("arguments dialog preserves pending input and restores trigger focus", async () => {
  mount();
  const trigger = screen.getByRole("button", { name: "Arguments" });
  await userEvent.click(trigger);
  const entry = await screen.findByRole("textbox", { name: "Add argument" });
  await userEvent.type(entry, "pending");
  await closeArguments();
  expect(trigger).toHaveTextContent("Arguments (1)");
  expect(trigger).toHaveFocus();
  await userEvent.click(trigger);
  expect(
    await screen.findByRole("textbox", { name: "Add argument" }),
  ).toHaveValue("pending");
});

async function documentationEditor() {
  if (!screen.queryByLabelText("Markdown documentation")) {
    fireEvent.mouseDown(
      screen.getByRole("tab", { name: "Write", hidden: true }),
      { button: 0, ctrlKey: false },
    );
  }

  return screen.findByLabelText("Markdown documentation");
}

test("draft documentation starts in Preview mode", () => {
  mount();

  expect(screen.getByRole("tab", { name: "Preview" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(
    screen.queryByLabelText("Markdown documentation"),
  ).not.toBeInTheDocument();
});

test("publication asks for confirmation and Cancel or Escape preserves the draft", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  mount();
  const publish = screen.getByRole("button", { name: "Publish" });

  await userEvent.click(publish);

  expect(
    screen.getByRole("alertdialog", { name: "Publish playground?" }),
  ).toHaveTextContent(
    "Anyone can view this playground and run their own edits. Future saves will immediately update the public playground.",
  );
  expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  expect(fetch).not.toHaveBeenCalled();
  expect(window.open).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );
  expect(publish).toHaveFocus();

  await userEvent.click(publish);
  await userEvent.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(publish).toHaveFocus();
  expect(fetch).not.toHaveBeenCalled();
  expect(window.open).not.toHaveBeenCalled();
  expect(screen.getByLabelText("C++ source code")).toHaveValue(
    playground.source,
  );
});

test("publishing requires saved edits and unpublishing retains local changes", async () => {
  const replace = vi.fn();
  const close = vi.fn();
  vi.stubGlobal(
    "open",
    vi.fn(() => ({ opener: window, location: { replace }, close })),
  );
  const fetch = vi.fn(async (url: string) =>
    Response.json({
      ...playground,
      status: url.endsWith("/unpublish") ? "DRAFT" : "PUBLISHED",
      version: url.endsWith("/unpublish") ? 3 : 2,
    }),
  );
  vi.stubGlobal("fetch", fetch);
  mount();
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Publish" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Publish playground" }),
  );
  await screen.findByRole("link", { name: "View Public" });
  expect(replace).toHaveBeenCalledWith(`/playgrounds/${playground.id}`);
  expect(close).not.toHaveBeenCalled();
  expect(fetch.mock.calls[0][0]).toBe(
    `/api/playgrounds/${playground.id}/publish`,
  );
  fireEvent.change(screen.getByLabelText("C++ source code"), {
    target: { value: "local experiment" },
  });
  await userEvent.click(screen.getByRole("button", { name: "Unpublish" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled(),
  );
  expect(screen.getByLabelText("C++ source code")).toHaveValue(
    "local experiment",
  );
  await closeArguments();
  expect(screen.getByText("Unsaved changes")).toBeVisible();
});

test("republishing confirms again and duplicate clicks submit only one publication", async () => {
  const replace = vi.fn();
  vi.stubGlobal(
    "open",
    vi.fn(() => ({ opener: window, location: { replace }, close: vi.fn() })),
  );
  let resolvePublication!: (value: Response) => void;
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ ...playground, status: "DRAFT", version: 3 }),
    )
    .mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolvePublication = resolve;
        }),
    );
  vi.stubGlobal("fetch", fetch);
  mount({ ...playground, status: "PUBLISHED", version: 2 });

  await userEvent.click(screen.getByRole("button", { name: "Unpublish" }));
  await userEvent.click(await screen.findByRole("button", { name: "Publish" }));

  expect(
    screen.getByRole("alertdialog", { name: "Publish playground?" }),
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(window.open).not.toHaveBeenCalled();

  const confirm = screen.getByRole("button", { name: "Publish playground" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);

  expect(fetch).toHaveBeenCalledTimes(2);
  expect(window.open).toHaveBeenCalledOnce();

  await act(async () =>
    resolvePublication(
      Response.json({ ...playground, status: "PUBLISHED", version: 4 }),
    ),
  );

  expect(
    await screen.findByRole("link", { name: "View Public" }),
  ).toBeVisible();
  expect(replace).toHaveBeenCalledWith(`/playgrounds/${playground.id}`);
});

test("Publish cannot expose unsaved source or an unsaved new playground", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const mounted = mount();
  fireEvent.change(screen.getByLabelText("C++ source code"), {
    target: { value: "unsaved" },
  });
  expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
  expect(fetch).not.toHaveBeenCalled();
  mounted.unmount();
  mount(null);
  await cancelMetadata();
  expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
});

test("publication validation errors preserve saved visibility and local content", async () => {
  const close = vi.fn();
  const replace = vi.fn();
  vi.stubGlobal(
    "open",
    vi.fn(() => ({ opener: window, location: { replace }, close })),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json(
        {
          status: 400,
          code: "validation_error",
          detail: "Check the submitted fields.",
          errors: { markdown: ["Documentation is required for publication."] },
        },
        { status: 400 },
      ),
    ),
  );
  mount();
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Publish" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Publish playground" }),
  );
  const dialog = await screen.findByRole("alertdialog", {
    name: "Cannot publish playground",
  });
  expect(dialog).toHaveTextContent(
    "Documentation (Write): Documentation is required for publication.",
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );
  expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
  expect(close).toHaveBeenCalledOnce();
  expect(replace).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("link", { name: "View Public" }),
  ).not.toBeInTheDocument();
  expect(screen.getByLabelText("C++ source code")).toHaveValue(
    playground.source,
  );
});

test("searching from a dirty draft asks before leaving and Cancel preserves edits", async () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  render(
    <NavigationGuard>
      <TopNavClient
        search={<NavigationSearch />}
        dashboard={null}
        account={null}
        mobileDashboard={null}
        mobileAccount={null}
      />
      <PlaygroundEditor initial={playground} accountId="author" />
    </NavigationGuard>,
  );
  await changeTitle("Unsaved search draft");
  const search = screen.getAllByRole("textbox", {
    name: "Search playgrounds and users",
  })[0];
  fireEvent.change(search, { target: { value: "binary" } });
  fireEvent.submit(search.closest("form")!);
  expect(await screen.findByRole("alertdialog")).toHaveTextContent(
    "unsaved changes",
  );
  await userEvent.click(screen.getByRole("button", { name: /^Cancel$/ }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );
  expect(
    window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
  ).toBe(false);
});

test("published Update confirms and Cancel or Escape preserves edits and pending arguments", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  mount({ ...playground, status: "PUBLISHED" });
  fireEvent.change(screen.getByLabelText("C++ source code"), {
    target: { value: "updated source" },
  });
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  fireEvent.change(
    await screen.findByRole("textbox", { name: "Add argument" }),
    { target: { value: "pending argument" } },
  );
  await closeArguments();
  const update = screen.getByRole("button", { name: "Update" });

  await closeArguments();
  await userEvent.click(update);

  expect(
    screen.getByRole("alertdialog", { name: "Update published playground?" }),
  ).toHaveTextContent(
    "These changes will immediately update the public playground. Anyone viewing it will see the saved changes.",
  );
  expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  expect(fetch).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(update).toHaveFocus();
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  expect(
    await screen.findByRole("textbox", { name: "Add argument" }),
  ).toHaveValue("pending argument");
  expect(
    screen.queryByRole("button", { name: /Remove argument/ }),
  ).not.toBeInTheDocument();
  await closeArguments();
  expect(screen.getByLabelText("C++ source code")).toHaveValue(
    "updated source",
  );

  await closeArguments();
  await userEvent.click(update);
  await userEvent.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(fetch).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  expect(
    await screen.findByRole("textbox", { name: "Add argument" }),
  ).toHaveValue("pending argument");
});

test("published shortcuts confirm one snapshot and preserve later edits", async () => {
  let finish!: (response: Response) => void;
  const fetch = vi.fn<(url: string, options: RequestInit) => Promise<Response>>(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );
  vi.stubGlobal("fetch", fetch);
  mount({ ...playground, status: "PUBLISHED" });
  const source = screen.getByLabelText("C++ source code");
  fireEvent.change(source, { target: { value: "confirmed snapshot" } });
  source.focus();
  fireEvent.keyDown(source, { key: "s", ctrlKey: true });
  fireEvent.keyDown(source, { key: "s", metaKey: true });

  expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  expect(fetch).not.toHaveBeenCalled();

  fireEvent.change(source, { target: { value: "newer local edit" } });
  const update = screen.getByRole("button", { name: "Update playground" });
  fireEvent.click(update);
  fireEvent.click(update);

  await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toMatchObject({
    source: "confirmed snapshot",
    version: playground.version,
  });

  await act(async () =>
    finish(
      Response.json({
        ...playground,
        status: "PUBLISHED",
        source: "confirmed snapshot",
        version: 2,
      }),
    ),
  );
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(source).toHaveValue("newer local edit");
  await closeArguments();
  expect(screen.getByText("Unsaved changes")).toBeVisible();
  expect(window.open).not.toHaveBeenCalled();

  source.focus();
  fireEvent.keyDown(source, { key: "s", metaKey: true });
  await userEvent.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(source).toHaveFocus();
  expect(fetch).toHaveBeenCalledOnce();
});

test("published updates validate pending arguments before confirmation and consume them only on approval", async () => {
  const fetch = vi.fn(async (_url: string, options: RequestInit) =>
    Response.json({
      ...playground,
      status: "PUBLISHED",
      ...JSON.parse(String(options.body)),
      version: 2,
    }),
  );
  vi.stubGlobal("fetch", fetch);
  mount({ ...playground, status: "PUBLISHED" });
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  let entry = await screen.findByRole("textbox", { name: "Add argument" });
  fireEvent.change(entry, { target: { value: "x".repeat(4097) } });
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Update" }));

  await screen.findByRole("dialog", { name: "Arguments" });
  entry = await screen.findByRole("textbox", { name: "Add argument" });
  expect(
    await screen.findByText("Use at most 4,096 UTF-8 bytes."),
  ).toBeInTheDocument();
  expect(entry).toHaveValue("x".repeat(4097));
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.change(entry, { target: { value: "pending argument" } });
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Update" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Update playground" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(JSON.parse(String(fetch.mock.calls[0][1].body)).arguments).toBe(
    '"pending argument"',
  );
  expect(screen.getByText("Saved", { exact: true })).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  entry = await screen.findByRole("textbox", { name: "Add argument" });
  expect(entry).toHaveValue("");
  await waitFor(() =>
    expect(
      screen.getByRole("button", {
        name: "Remove argument 1: pending argument",
      }),
    ).toBeVisible(),
  );
  await closeArguments();
  expect(screen.getByText("Saved", { exact: true })).toBeVisible();
});

test.each(["different-account", null])(
  "account change to %s during confirmation prevents a published update",
  async (userId) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const initial = { ...playground, status: "PUBLISHED" as const };
    const view = mount(initial);
    fireEvent.change(screen.getByLabelText("C++ source code"), {
      target: { value: "private edit" },
    });
    await closeArguments();
    await userEvent.click(screen.getByRole("button", { name: "Update" }));
    auth.userId = userId;
    view.rerender(
      <NavigationGuard>
        <a href="/dashboard">Dashboard</a>
        <PlaygroundEditor initial={initial} accountId="author" />
      </NavigationGuard>,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Update playground" }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );

    expect(fetch).not.toHaveBeenCalled();
    await closeProblem();
    expect(screen.getByLabelText("C++ source code")).toHaveValue(
      "private edit",
    );
  },
);

test("hiding the editor cancels a published update confirmation", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const scene = (mode: "visible" | "hidden") => (
    <NavigationGuard>
      <Activity mode={mode}>
        <PlaygroundEditor
          initial={{ ...playground, status: "PUBLISHED" }}
          accountId="author"
        />
      </Activity>
    </NavigationGuard>
  );
  const view = render(scene("visible"));
  fireEvent.change(screen.getByLabelText("C++ source code"), {
    target: { value: "retained edit" },
  });
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Update" }));

  await act(async () => view.rerender(scene("hidden")));
  view.rerender(scene("visible"));

  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.getByLabelText("C++ source code")).toHaveValue("retained edit");
  expect(screen.getByRole("button", { name: "Update" })).toBeEnabled();
});

test("failed published updates preserve edits and require confirmation on retry", async () => {
  const fetch = vi.fn(async () =>
    Response.json(
      { code: "api_unavailable", detail: "Try again later." },
      { status: 503 },
    ),
  );
  vi.stubGlobal("fetch", fetch);
  mount({ ...playground, status: "PUBLISHED" });
  fireEvent.change(screen.getByLabelText("C++ source code"), {
    target: { value: "retained edit" },
  });
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Update" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Update playground" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(screen.getByRole("dialog", { name: "Save failed" })).toHaveTextContent(
    "Try again later.",
  );
  await closeProblem();
  expect(screen.getByLabelText("C++ source code")).toHaveValue("retained edit");
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Update" }));

  expect(
    screen.getByRole("alertdialog", { name: "Update published playground?" }),
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledOnce();
});

test("Publish lists all missing fields in a Close-only dialog before confirmation", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  mount({
    ...playground,
    title: " \t",
    description: "",
    markdown: "\n",
    source: " ",
  });

  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Publish" }));

  const dialog = screen.getByRole("alertdialog", {
    name: "Cannot publish playground",
  });
  expect(dialog).toHaveTextContent("Fix the following fields, then try again.");
  expect(dialog).toHaveTextContent(
    "Title (Settings): Enter a title before publishing.",
  );
  expect(dialog).toHaveTextContent(
    "Description (Settings): Enter a description before publishing.",
  );
  expect(dialog).toHaveTextContent(
    "Documentation (Write): Add documentation before publishing.",
  );
  expect(dialog).toHaveTextContent(
    "Source code (code editor): Add source code before publishing.",
  );
  expect(within(dialog).getAllByRole("button")).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
  expect(window.open).not.toHaveBeenCalled();

  await userEvent.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(screen.getByRole("button", { name: "Publish" })).toHaveFocus();
  expect(fetch).not.toHaveBeenCalled();
});

test("published Update reports multiple missing fields before confirmation and preserves content", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  mount({ ...playground, status: "PUBLISHED" });
  fireEvent.change(await documentationEditor(), { target: { value: " \n" } });
  fireEvent.change(screen.getByLabelText("C++ source code"), {
    target: { value: " " },
  });
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Update" }));

  const dialog = screen.getByRole("alertdialog", {
    name: "Cannot update playground",
  });
  expect(dialog).toHaveTextContent(
    "Documentation (Write): Add documentation before publishing.",
  );
  expect(dialog).toHaveTextContent(
    "Source code (code editor): Add source code before publishing.",
  );
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(screen.getByLabelText("Markdown documentation")).toHaveValue(" \n");
  expect(screen.getByLabelText("C++ source code")).toHaveValue(" ");
  expect(fetch).not.toHaveBeenCalled();
});

test.each(["Publish", "Update"])(
  "%s argument validation failures open Arguments and preserve other field errors",
  async (action) => {
    const fetch = vi.fn(async () =>
      Response.json(
        {
          code: "validation_error",
          detail: "Check the submitted fields.",
          errors: {
            title: ["Use at most 120 characters."],
            tags: {
              "0": [
                "Use 2–30 letters, digits, underscores, or hyphens per tag.",
              ],
            },
            arguments: ["Use at most 64 arguments."],
          },
        },
        { status: 400 },
      ),
    );
    vi.stubGlobal("fetch", fetch);
    mount({
      ...playground,
      status: action === "Publish" ? "DRAFT" : "PUBLISHED",
    });

    if (action === "Update") {
      fireEvent.change(screen.getByLabelText("C++ source code"), {
        target: { value: "retained edits" },
      });
    }

    await userEvent.click(screen.getByRole("button", { name: action }));
    await userEvent.click(
      screen.getByRole("button", { name: `${action} playground` }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Arguments" });
    expect(
      within(dialog).getByText("Use at most 64 arguments."),
    ).toBeInTheDocument();
    await closeArguments();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Title (Settings): Use at most 120 characters.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tags (Settings): Use 2–30 letters, digits, underscores, or hyphens per tag.",
    );
    expect(fetch).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Arguments" })).toHaveFocus();
    expect(screen.getByLabelText("C++ source code")).toHaveValue(
      action === "Update" ? "retained edits" : playground.source,
    );
  },
);

test("server-rejected published updates preserve pending argument text outside chips", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json(
        {
          code: "validation_error",
          detail: "Check fields.",
          errors: { source: ["Add source code before publishing."] },
        },
        { status: 400 },
      ),
    ),
  );
  mount({ ...playground, status: "PUBLISHED" });
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  const entry = await screen.findByRole("textbox", { name: "Add argument" });
  fireEvent.change(entry, { target: { value: "keep pending" } });
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Update" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Update playground" }),
  );
  await screen.findByRole("alertdialog", { name: "Cannot update playground" });
  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );

  expect(entry).toHaveValue("keep pending");
  expect(
    screen.queryByRole("button", { name: /Remove argument/ }),
  ).not.toBeInTheDocument();
});

test("new playground requires an explicit choice and initial Cancel returns to Dashboard", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  mount(null);

  expect(screen.getByRole("combobox", { name: "Language" })).toHaveAttribute(
    "data-placeholder",
  );
  expect(screen.getByLabelText("Save")).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(screen.getByText("Choose a supported language.")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(router.replace).toHaveBeenCalledWith("/dashboard");
  expect(fetch).not.toHaveBeenCalled();
});

async function mountLanguageChoices() {
  const python = {
    ...cpp,
    key: "python",
    name: "Python",
    label: "Python test runtime",
    editor_language: "python",
    filename: "main.py",
    starter: 'print("Hello")\n',
  };
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json([cpp, python])),
  );
  render(
    <LanguagesProvider>
      <NavigationGuard>
        <PlaygroundEditor initial={null} accountId="author" />
      </NavigationGuard>
    </LanguagesProvider>,
  );
  await waitFor(() =>
    expect(screen.getByRole("combobox", { name: "Language" })).toBeEnabled(),
  );
  return python;
}

test("language switching replaces starters but edited source requires atomic confirmation", async () => {
  const python = await mountLanguageChoices();
  await applyMetadata();
  const source = screen.getByRole("textbox", { name: "C++ source code" });
  expect(source).toHaveValue(cpp.starter);
  await userEvent.clear(source);
  await userEvent.type(source, "// author changes");
  await openMetadata();
  await userEvent.click(screen.getByRole("combobox", { name: "Language" }));
  await userEvent.click(screen.getByRole("option", { name: "Python" }));
  await userEvent.click(await screen.findByRole("button", { name: "Apply" }));
  const confirmation = await screen.findByRole("alertdialog");
  await userEvent.click(
    within(confirmation).getByRole("button", { name: "Cancel" }),
  );
  expect(source).toHaveValue("// author changes");
  await userEvent.click(await screen.findByRole("button", { name: "Apply" }));
  await userEvent.click(
    within(await screen.findByRole("alertdialog")).getByRole("button", {
      name: "Change language",
    }),
  );
  await waitFor(() => expect(source).toHaveValue(python.starter));
  expect(screen.getByText("main.py · Python test runtime")).toBeVisible();
});

test("an uncertain first save keeps language selection locked", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("lost response")));
  mount(null);
  await applyMetadata();
  await closeArguments();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByRole("dialog", { name: "Save failed" });
  await closeProblem();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled(),
  );
  await openMetadata();
  expect(screen.getByRole("combobox", { name: "Language" })).toBeDisabled();
  await waitFor(() =>
    expect(
      screen.getByText(
        "Language cannot change while a save is pending or needs recovery.",
      ),
    ).toBeVisible(),
  );
});

test("arguments alone require confirmation and same-language Apply preserves them", async () => {
  const python = await mountLanguageChoices();
  await userEvent.type(screen.getByLabelText("Title"), "Keep documentation");
  await applyMetadata();
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  await userEvent.type(
    await screen.findByRole("textbox", { name: "Add argument" }),
    "keep{Enter}",
  );
  await openMetadata();
  await applyMetadata();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Arguments" }));
  expect(
    screen.getByRole("button", { name: "Remove argument 1: keep" }),
  ).toBeInTheDocument();
  await openMetadata();
  await userEvent.click(screen.getByRole("combobox", { name: "Language" }));
  await userEvent.click(screen.getByRole("option", { name: "Python" }));
  await userEvent.click(await screen.findByRole("button", { name: "Apply" }));
  const confirmation = await screen.findByRole("alertdialog");
  await userEvent.click(
    within(confirmation).getByRole("button", { name: "Cancel" }),
  );
  await userEvent.click(await screen.findByRole("button", { name: "Apply" }));
  await userEvent.click(
    within(await screen.findByRole("alertdialog")).getByRole("button", {
      name: "Change language",
    }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("textbox", { name: "Python source code" }),
    ).toHaveValue(python.starter),
  );
  expect(
    screen.queryByRole("button", { name: "Remove argument 1: keep" }),
  ).not.toBeInTheDocument();
  expect(await documentationEditor()).toHaveValue("# Keep documentation");
});

test("saved Python retains its runtime label and source when the catalog is unavailable", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(
    <LanguagesProvider>
      <NavigationGuard>
        <PlaygroundEditor
          initial={{
            ...playground,
            language: "python",
            source: 'print("saved")\n',
          }}
          accountId="author"
        />
      </NavigationGuard>
    </LanguagesProvider>,
  );
  expect(
    screen.getByRole("textbox", { name: "Python source code" }),
  ).toHaveValue('print("saved")\n');
  expect(screen.getByText("main.py · Python 3.14")).toBeVisible();
});

test("saved JavaScript retains its runtime label and source when the catalog is unavailable", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(
    <LanguagesProvider>
      <NavigationGuard>
        <PlaygroundEditor
          initial={{
            ...playground,
            language: "javascript",
            source: 'console.log("saved")\n',
          }}
          accountId="author"
        />
      </NavigationGuard>
    </LanguagesProvider>,
  );
  expect(
    screen.getByRole("textbox", { name: "JavaScript source code" }),
  ).toHaveValue('console.log("saved")\n');
  expect(screen.getByText("main.mjs · JavaScript (Node.js 26)")).toBeVisible();
});

test.each(["publish", "unpublish"])(
  "%s request failures use an action dialog and preserve visibility",
  async (action) => {
    const fetch = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetch);
    mount({
      ...playground,
      status: action === "publish" ? "DRAFT" : "PUBLISHED",
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: action === "publish" ? "Publish" : "Unpublish",
      }),
    );

    if (action === "publish") {
      await userEvent.click(
        screen.getByRole("button", { name: "Publish playground" }),
      );
    }

    const dialog = await screen.findByRole("dialog", {
      name: action === "publish" ? "Publish failed" : "Unpublish failed",
    });
    expect(dialog).toHaveTextContent("Check your connection");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Close" }),
    );
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(
      screen.getByRole("button", {
        name: action === "publish" ? "Publish" : "Unpublish",
      }),
    ).toBeEnabled();
    expect(fetch).toHaveBeenCalledOnce();
  },
);
