import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import PlaygroundDashboard from "@/components/Playgrounds/PlaygroundDashboard";
import { playground } from "../fixtures/playgrounds";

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
  expect(screen.getByRole("link", { name: "Binary search" })).toHaveAttribute(
    "href",
    `/playgrounds/${playground.id}/edit`,
  );
  expect(screen.getByText("C++23")).toBeVisible();
  expect(screen.getByText("Find an item in a sorted list.")).toBeVisible();
  expect(screen.getByRole("link", { name: "Drafts" })).toHaveAttribute(
    "href",
    expect.stringContaining("status=DRAFT"),
  );
  expect(screen.getByLabelText("Playgrounds per page")).toHaveValue("10");
  await user.click(screen.getByRole("button", { name: "Playground actions" }));
  expect(
    screen.queryByRole("button", { name: "Copy link" }),
  ).not.toBeInTheDocument();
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
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "confirm deletion again",
  );
  expect(fetch).toHaveBeenCalledTimes(1);
});
