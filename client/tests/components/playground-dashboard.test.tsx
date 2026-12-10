import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import PlaygroundCard from "@/components/Playgrounds/PlaygroundCard";
import PlaygroundDashboard from "@/components/Playgrounds/PlaygroundDashboard";
import { playground } from "../fixtures/playgrounds";

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

test("cards expose metadata, filters, page sizes, and confirmed version-checked deletion", async () => {
  const user = userEvent.setup();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  render(
    <PlaygroundDashboard
      data={{ items: [playground], page: 0, size: 10, totalElements: 1 }}
    />,
  );

  expect(
    screen.queryByRole("link", { name: "Binary search" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Binary search" })).toBeVisible();

  expect(screen.getByText("C++")).toBeVisible();
  expect(screen.getByText("Find an item in a sorted list.")).toBeVisible();
  expect(screen.getByRole("link", { name: "Drafts" })).toHaveAttribute(
    "href",
    expect.stringContaining("status=DRAFT"),
  );

  expect(
    screen
      .getByLabelText("Playgrounds per page")
      .querySelector("[data-slot=select-value]"),
  ).toHaveTextContent("10");
  await user.click(screen.getByRole("button", { name: "Playground actions" }));
  expect(
    screen.queryByRole("button", { name: "Copy link" }),
  ).not.toBeInTheDocument();

  await user.click(screen.getByRole("menuitem", { name: "Delete" }));
  expect(screen.getByRole("alertdialog")).toHaveTextContent(
    "Delete “Binary search” permanently?",
  );

  expect(screen.getByRole("button", { name: "Delete" })).toHaveClass(
    "bg-destructive",
  );
  await user.click(screen.getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  expect(fetch).toHaveBeenCalledWith(
    `/api/playgrounds/${playground.id}?version=1`,
    expect.objectContaining({ method: "DELETE" }),
  );
});

test("a stale deletion refreshes the card and requires another confirmation", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const fetch = vi
    .fn()
    .mockResolvedValue(
      Response.json(
        { detail: "Changed in another tab.", code: "version_conflict" },
        { status: 409 },
      ),
    );

  vi.stubGlobal("fetch", fetch);
  render(
    <PlaygroundDashboard
      data={{ items: [playground], page: 0, size: 10, totalElements: 1 }}
    />,
  );

  await userEvent.click(
    screen.getByRole("button", { name: "Playground actions" }),
  );

  await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "confirm deletion again",
  );

  const dialog = screen.getByRole("dialog", { name: "Delete failed" });
  await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  await userEvent.click(
    await screen.findByRole("button", { name: "Playground actions" }),
  );
  await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
  expect(screen.getByRole("alertdialog")).toHaveTextContent("Delete");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("expansion reads current full source on demand, refreshes newer cards, and retries failures", async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(
      Response.json({ ...playground, source: "latest source", version: 2 }),
    );

  vi.stubGlobal("fetch", fetch);
  render(
    <PlaygroundDashboard
      data={{ items: [playground], page: 0, size: 10, totalElements: 1 }}
    />,
  );

  expect(screen.getByLabelText("Code preview")).toHaveTextContent("int main()");
  expect(fetch).not.toHaveBeenCalled();
  await userEvent.click(
    screen.getByRole("button", { name: "Playground actions" }),
  );
  await userEvent.click(
    screen.getByRole("menuitem", { name: "View saved source" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("connection");
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByLabelText("Full source code")).toHaveTextContent(
    "latest source",
  );

  expect(router.refresh).toHaveBeenCalled();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});

test("closing a pending code viewer ignores its late response", async () => {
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

  render(
    <PlaygroundDashboard
      data={{ items: [playground], page: 0, size: 10, totalElements: 1 }}
    />,
  );

  await userEvent.click(
    screen.getByRole("button", { name: "Playground actions" }),
  );
  await userEvent.click(
    screen.getByRole("menuitem", { name: "View saved source" }),
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Close Saved source" }),
  );

  finish(Response.json({ ...playground, source: "late source", version: 2 }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );

  expect(screen.queryByText("late source")).not.toBeInTheDocument();
});

test("card action menus close when navigation hides the dashboard", async () => {
  const { Activity } = await import("react");
  const scene = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <PlaygroundDashboard
        data={{ items: [playground], page: 0, size: 10, totalElements: 1 }}
      />
    </Activity>
  );

  const view = render(scene("visible"));
  await userEvent.click(
    screen.getByRole("button", { name: "Playground actions" }),
  );

  await waitFor(() =>
    expect(screen.getByRole("menuitem", { name: "Edit" })).toBeVisible(),
  );

  view.rerender(scene("hidden"));
  view.rerender(scene("visible"));
  await waitFor(() =>
    expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
  );

  expect(
    screen.getByRole("button", { name: "Playground actions" }),
  ).toHaveAttribute("aria-expanded", "false");
});

test("loading and error results retain dashboard controls", () => {
  const view = render(
    <PlaygroundDashboard
      data={{ items: [], page: 0, size: 10, totalElements: 0 }}
      loading
    />,
  );

  expect(screen.getByLabelText("Playgrounds per page")).toBeVisible();
  expect(screen.getByRole("navigation", { name: "Pagination" })).toBeVisible();
  view.rerender(
    <PlaygroundDashboard
      data={{ items: [], page: 0, size: 10, totalElements: 0 }}
      error="Offline"
    />,
  );

  expect(screen.getByRole("alert")).toHaveTextContent("Offline");
  expect(screen.getByRole("link", { name: "Drafts" })).toBeVisible();
});

test("public profile cards link the entire surface and only expose author controls to owners", async () => {
  const view = render(
    <PlaygroundCard
      playground={{ ...playground, status: "PUBLISHED" }}
      publicView
      canManage={false}
    />,
  );
  expect(screen.getByText("C++")).toBeVisible();
  expect(screen.getByRole("link", { name: "Binary search" })).toHaveAttribute(
    "href",
    `/playgrounds/${playground.id}`,
  );
  expect(
    screen.queryByRole("button", { name: "Playground actions" }),
  ).not.toBeInTheDocument();
  view.rerender(
    <PlaygroundCard
      playground={{ ...playground, status: "PUBLISHED" }}
      publicView
      canManage
    />,
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Playground actions" }),
  );
  expect(screen.getByRole("menuitem", { name: "Edit" })).toHaveAttribute(
    "href",
    `/playgrounds/${playground.id}/edit`,
  );
  await waitFor(() =>
    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeVisible(),
  );
  expect(
    screen.getByRole("menuitem", { name: "View saved source" }),
  ).toBeVisible();
});

test("public saved-source icon reads public content without author credentials", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(playground));
  vi.stubGlobal("fetch", fetch);
  render(
    <PlaygroundCard
      playground={{ ...playground, status: "PUBLISHED" }}
      publicView
      canManage={false}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Expand code" }));
  expect(await screen.findByLabelText("Full source code")).toHaveTextContent(
    "int main()",
  );
  expect(fetch).toHaveBeenCalledWith(
    `/api/playgrounds/${playground.id}`,
    expect.objectContaining({ method: "GET" }),
  );
});

test("empty metadata reserves description and tag placeholders", () => {
  render(
    <PlaygroundCard
      playground={{
        ...playground,
        description: "",
        tags: [],
      }}
    />,
  );
  expect(screen.getByText("No description")).toBeVisible();
  expect(screen.getByText("No tags")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Read more" }),
  ).not.toBeInTheDocument();
});

test.each(["DRAFT", "PUBLISHED"] as const)(
  "saved source shows only the public version for %s playgrounds",
  async (status) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          ...playground,
          status,
          version: 19,
          public_version: status === "PUBLISHED" ? 3 : null,
        }),
      ),
    );
    render(
      <PlaygroundDashboard
        data={{
          items: [{ ...playground, status }],
          page: 0,
          size: 10,
          totalElements: 1,
        }}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Playground actions" }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: "View saved source" }),
    );
    await screen.findByLabelText("Full source code");

    if (status === "PUBLISHED") {
      expect(screen.getByText(/Version 3/)).toBeInTheDocument();
    } else {
      expect(screen.queryByText(/version/i)).not.toBeInTheDocument();
    }

    expect(screen.queryByText(/version 19/)).not.toBeInTheDocument();
  },
);

test.each(["DRAFT", "PUBLISHED"] as const)(
  "%s dashboard cards expose View Public only when published",
  async (status) => {
    const user = userEvent.setup();
    render(<PlaygroundCard playground={{ ...playground, status }} canManage />);
    await user.click(
      screen.getByRole("button", { name: "Playground actions" }),
    );

    if (status === "PUBLISHED") {
      expect(
        screen.getByRole("menuitem", { name: "View Public" }),
      ).toHaveAttribute("href", `/playgrounds/${playground.id}`);
    } else {
      expect(
        screen.queryByRole("menuitem", { name: "View Public" }),
      ).not.toBeInTheDocument();
    }
  },
);
