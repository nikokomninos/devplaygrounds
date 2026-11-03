import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { Activity } from "react";
import PlaygroundEditor from "@/components/Playgrounds/PlaygroundEditor";
import NavigationGuard from "@/components/Common/NavigationGuard";
import { playground } from "../fixtures/playgrounds";

const { auth, router } = vi.hoisted(() => ({
  auth: { isLoaded: true, userId: "author" as string | null },
  router: { push: vi.fn(), refresh: vi.fn(), bfcacheId: "first" },
}));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => auth }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/dynamic", () => ({
  default: () =>
    function EditorBoundary({
      value,
      onChange,
    }: {
      value: string;
      onChange: (value: string) => void;
    }) {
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
  auth.userId = "author";
  router.bfcacheId = "first";
  window.history.replaceState(null, "", "/playgrounds/new");
});
function mount(initial: typeof playground | null = playground) {
  return render(
    <NavigationGuard>
      <PlaygroundEditor initial={initial} accountId="author" />
    </NavigationGuard>,
  );
}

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
  const title = screen.getByLabelText("Title");
  await userEvent.clear(title);
  await userEvent.type(title, "Submitted");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(title).toBeEnabled();
  await userEvent.type(title, " later");
  await act(async () =>
    finish(Response.json({ ...playground, title: "Submitted", version: 2 })),
  );
  expect(title).toHaveValue("Submitted later");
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
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await userEvent.type(
    screen.getByLabelText("Markdown documentation"),
    "Newer text",
  );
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
  expect(screen.getByLabelText("Markdown documentation")).toHaveValue(
    "Newer text",
  );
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
  await userEvent.type(screen.getByLabelText("Title"), " local");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Changed in another tab.",
  );
  expect(screen.getByLabelText("Title")).toHaveValue("Binary search local");
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  await userEvent.click(
    screen.getByRole("button", { name: "Reload saved version" }),
  );
  expect(fetch).toHaveBeenCalledTimes(1);
  confirm.mockReturnValue(true);
  fetch.mockResolvedValue(
    Response.json({ ...playground, title: "Server copy", version: 2 }),
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Reload saved version" }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Title")).toHaveValue("Server copy"),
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
        markdown: "",
        tags: [],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        ...playground,
        title: "Newer",
        markdown: "",
        tags: [],
        version: 2,
      }),
    );
  vi.stubGlobal("fetch", fetch);
  mount(null);
  await userEvent.type(screen.getByLabelText("Title"), "Original");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("connection");
  await userEvent.clear(screen.getByLabelText("Title"));
  await userEvent.type(screen.getByLabelText("Title"), "Newer");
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
  await userEvent.type(screen.getByLabelText("Title"), "Local work");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "changed in another tab",
  );
  expect(screen.getByLabelText("Title")).toHaveValue("Local work");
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
  await userEvent.type(screen.getByLabelText("Title"), "First draft");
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
  expect(screen.getByRole("heading", { name: "New playground" })).toBeVisible();
});

test("failed conflict reload never unlocks saving over the recovered version", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ...playground, version: 2 }))
    .mockRejectedValueOnce(new Error("offline"));
  vi.stubGlobal("fetch", fetch);
  mount(null);
  await userEvent.type(screen.getByLabelText("Title"), "Local work");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await userEvent.click(
    await screen.findByRole("button", { name: "Reload saved version" }),
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("connection"),
  );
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
  await userEvent.type(screen.getByLabelText("Title"), "Local draft");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  view.rerender(scene("hidden"));
  window.history.replaceState(null, "", "/dashboard");
  await act(async () => finish(Response.json(playground, { status: 201 })));
  expect(window.location.pathname).toBe("/dashboard");
  window.history.replaceState(null, "", "/playgrounds/new");
  view.rerender(scene("visible"));
  expect(screen.getByLabelText("Title")).toHaveValue("Local draft");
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
  await userEvent.type(screen.getByLabelText("Title"), " local");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(
    await screen.findByRole("link", { name: "Sign in in another tab" }),
  ).toHaveAttribute("target", "_blank");
  expect(screen.getByLabelText("Title")).toHaveValue("Binary search local");
});

test("switching accounts blocks save and preserves the original editor", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  auth.userId = "different-account";
  mount();
  await userEvent.type(screen.getByLabelText("Title"), " local");
  expect(screen.getByRole("alert")).toHaveTextContent("original account");
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(fetch).not.toHaveBeenCalled();
});

test("preview keeps code visible, omits images and raw HTML, and blocks unsafe links", async () => {
  mount();
  fireEvent.change(screen.getByLabelText("Markdown documentation"), {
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
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  mount();
  await userEvent.type(screen.getByLabelText("Title"), " local");
  await userEvent.click(screen.getByRole("link", { name: "Dashboard" }));
  expect(confirm).toHaveBeenCalledWith(
    expect.stringContaining("unsaved changes"),
  );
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
  await userEvent.type(screen.getByLabelText("Title"), "Original");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Server rule.")).toBeVisible();
  await userEvent.clear(screen.getByLabelText("Title"));
  await userEvent.type(screen.getByLabelText("Title"), " Fixed ");
  await userEvent.type(screen.getByLabelText("Tags"), "Binary Search");
  await userEvent.keyboard("{Control>}s{/Control}");
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
    title: " Fixed ",
    tags: ["Binary Search"],
  });
  await waitFor(() =>
    expect(screen.getByLabelText("Title")).toHaveValue("Fixed"),
  );
  expect(screen.getByLabelText("Tags")).toHaveValue("binary_search");
});

test("deletion requires confirmation and leaves for the dashboard only on success", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  mount();
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(fetch).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/dashboard"));
});
