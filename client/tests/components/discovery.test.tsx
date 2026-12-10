import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import Discovery from "@/components/Discovery/Discovery";
import { DiscoveryPageSkeleton } from "@/components/Discovery/DiscoverySkeleton";
import { LanguagesProvider } from "@/lib/languages";
import type { DiscoveryResults } from "@/lib/discovery";

const navigation = vi.hoisted(() => ({
  pathname: "/browse",
  params: new URLSearchParams(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push }),
  usePathname: () => navigation.pathname,
  useSearchParams: () => navigation.params,
}));
vi.mock("@clerk/nextjs", () => ({ useUser: () => ({ user: null }) }));

const empty: DiscoveryResults = {
  playgrounds: { items: [], page: 0, size: 10, totalElements: 0 },
  users: { items: [], page: 0, size: 10, totalElements: 0 },
};

beforeEach(() => {
  navigation.pathname = "/browse";
  navigation.params = new URLSearchParams();
});

test.each([
  { query: "", scope: "all", cards: 4 },
  { query: "binary", scope: "title", cards: 4 },
  { query: "binary", scope: "users", cards: 2 },
  { query: "binary", scope: "all", cards: 6 },
])(
  "page fallback matches $scope scope for '$query'",
  ({ query, scope, cards }) => {
    render(<DiscoveryPageSkeleton query={query} scope={scope} />);

    expect(
      screen.getByRole("heading", {
        name: query ? "Search Results" : "Browse",
      }),
    ).toBeVisible();
    const status = screen.getByRole("status", {
      name: "Loading discovery results",
    });
    expect(status).toHaveTextContent("Loading discovery results");
    expect(status.querySelectorAll(".animate-pulse")).toHaveLength(cards);
    expect(status.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  },
);

test("results loading retains filters and sort, then offers retry and the empty state", async () => {
  let finish!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url.includes("/tags")
        ? Promise.resolve(Response.json([]))
        : new Promise<Response>((resolve) => {
            finish = resolve;
          }),
    ),
  );
  render(<Discovery currentUsername={null} />);

  expect(
    screen.getByRole("status", { name: "Loading discovery results" }),
  ).toBeVisible();
  expect(
    screen.getByRole("combobox", { name: "Sort playgrounds" }),
  ).toBeEnabled();
  expect(
    screen.getByRole("complementary", { name: "Discovery filters" }),
  ).toBeInTheDocument();
  await act(async () => finish(new Response(null, { status: 503 })));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unable to load discovery results",
  );
  expect(
    screen.queryByRole("status", { name: "Loading discovery results" }),
  ).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(
    screen.getByRole("status", { name: "Loading discovery results" }),
  ).toBeVisible();
  await act(async () => finish(Response.json(empty)));
  await waitFor(() =>
    expect(screen.getByText("No playgrounds found.")).toBeVisible(),
  );
  expect(
    screen.queryByRole("status", { name: "Loading discovery results" }),
  ).not.toBeInTheDocument();
});

test("a newer user search replaces its skeleton and ignores an older response", async () => {
  const requests: Array<(response: Response) => void> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url.includes("/tags")
        ? Promise.resolve(Response.json([]))
        : new Promise<Response>((resolve) => {
            requests.push(resolve);
          }),
    ),
  );
  navigation.pathname = "/search";
  navigation.params = new URLSearchParams("q=old&scope=users");
  const view = render(<Discovery currentUsername={null} />);
  expect(
    screen.getByRole("status", { name: "Loading discovery results" }),
  ).toBeVisible();

  navigation.params = new URLSearchParams("q=new&scope=users");
  view.rerender(<Discovery currentUsername={null} />);
  await act(async () =>
    requests[1](
      Response.json({
        ...empty,
        users: {
          ...empty.users,
          totalElements: 1,
          items: [
            {
              username: "new",
              display_name: "New person",
              bio: "",
              avatar_url: null,
              created_at: "2026-12-01",
              published_playground_count: 0,
            },
          ],
        },
      }),
    ),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: "Open @new's profile" }),
    ).toBeVisible(),
  );
  expect(
    screen.queryByRole("status", { name: "Loading discovery results" }),
  ).not.toBeInTheDocument();

  await act(async () => requests[0](Response.json(empty)));
  expect(
    screen.getByRole("link", { name: "Open @new's profile" }),
  ).toBeVisible();
  expect(screen.queryByText("No users found.")).not.toBeInTheDocument();
});

test("filter loading keeps row placeholders instead of switching to text and a spinner", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => {})),
  );
  render(
    <LanguagesProvider>
      <Discovery currentUsername={null} />
    </LanguagesProvider>,
  );

  for (const name of ["Loading languages", "Loading tags"]) {
    const status = screen.getByRole("status", { name });
    expect(status.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
    expect(status.querySelectorAll(".bg-muted").length).toBeGreaterThan(1);
  }
});

test("initial sort and tag-search controls show their known values immediately", () => {
  render(<DiscoveryPageSkeleton />);

  expect(
    screen
      .getByRole("combobox", { name: "Sort playgrounds" })
      .querySelector("[data-slot=select-value]"),
  ).toHaveTextContent("Recently Published");
  expect(screen.getByPlaceholderText("Search tags")).toBeDisabled();
});

test.each([
  { query: "binary", sort: "relevance", label: "Relevance" },
  { query: "", sort: "updated", label: "Recently Updated" },
])("initial sort preserves $sort from the URL", ({ query, sort, label }) => {
  render(<DiscoveryPageSkeleton query={query} sort={sort} />);

  expect(
    screen
      .getByRole("combobox", { name: "Sort playgrounds" })
      .querySelector("[data-slot=select-value]"),
  ).toHaveTextContent(label);
});
