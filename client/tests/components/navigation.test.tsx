import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import type { ReactNode } from "react";
import TopNavClient from "@/components/Navigation/TopNavClient";
import NavigationSearch from "@/components/Navigation/NavigationSearch";
import NavigationGuard from "@/components/Common/NavigationGuard";
import DashboardLink from "@/components/Navigation/DashboardLink";
import AuthControls from "@/components/Navigation/AuthControls";

const session = vi.hoisted(() => ({ isLoaded: false, isSignedIn: false }));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => session,
  UserButton: Object.assign(
    ({ fallback }: { fallback: ReactNode }) =>
      session.isLoaded ? <button aria-label="Account menu" /> : fallback,
    { MenuItems: () => null, Link: () => null },
  ),
}));

const route = vi.hoisted(() => ({
  pathname: "/browse",
  params: "",
  push: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(route.params),
  useRouter: () => ({ push: route.push }),
}));

function navigation(initialSignedIn: boolean | null, withSearch = false) {
  return (
    <TopNavClient
      search={withSearch ? <NavigationSearch /> : null}
      dashboard={<DashboardLink initialSignedIn={initialSignedIn} />}
      account={<AuthControls initialSignedIn={initialSignedIn} />}
      mobileDashboard={
        <DashboardLink mobile initialSignedIn={initialSignedIn} />
      }
      mobileAccount={<AuthControls mobile initialSignedIn={initialSignedIn} />}
    />
  );
}

beforeEach(() => {
  route.pathname = "/browse";
  route.params = "";
  route.push.mockClear();
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  session.isLoaded = false;
  session.isSignedIn = false;
});

test("server sign-in state renders Dashboard before Clerk loads and follows later sign-out", async () => {
  const { rerender } = render(navigation(true));
  expect(screen.getByRole("link", { name: "Dashboard" })).toBeVisible();
  expect(screen.getByRole("status", { name: "Loading account" })).toHaveClass(
    "animate-pulse",
    "rounded-md",
    "bg-muted",
    "motion-reduce:animate-none",
  );

  expect(
    screen.queryByRole("link", { name: "Sign in" }),
  ).not.toBeInTheDocument();

  session.isLoaded = true;
  session.isSignedIn = true;
  rerender(navigation(true));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Account menu" })).toBeVisible(),
  );

  session.isSignedIn = false;
  rerender(navigation(true));
  await waitFor(() =>
    expect(
      screen.queryByRole("link", { name: "Dashboard" }),
    ).not.toBeInTheDocument(),
  );

  await waitFor(() =>
    expect(screen.getByRole("link", { name: "Sign in" })).toBeVisible(),
  );
});

test("server signed-out state shows Sign in immediately", () => {
  render(navigation(false));
  expect(screen.getByRole("link", { name: "Sign in" })).toBeVisible();
  expect(
    screen.queryByRole("status", { name: "Loading account" }),
  ).not.toBeInTheDocument();
});

test("mobile navigation remains interactive while auth is unresolved", async () => {
  const user = userEvent.setup();
  const { rerender } = render(navigation(null));
  await user.click(screen.getByRole("button", { name: "Open navigation" }));
  expect(
    screen.getByRole("button", { name: "Close navigation" }),
  ).toHaveAttribute("aria-expanded", "true");

  expect(
    screen.queryByRole("link", { name: "Sign In" }),
  ).not.toBeInTheDocument();

  session.isLoaded = true;
  rerender(navigation(null));
  expect(
    await screen.findByRole("link", { name: "Sign In" }),
  ).toBeInTheDocument();
});

test("signed-in controls hydrate without mismatches when Clerk is already loaded in the browser", async () => {
  const { renderToString } = await import("react-dom/server");
  const { hydrateRoot } = await import("react-dom/client");
  const controls = (
    <>
      <DashboardLink initialSignedIn={true} />
      <AuthControls initialSignedIn={true} />
    </>
  );

  const container = document.createElement("div");
  container.innerHTML = renderToString(controls);
  document.body.append(container);
  session.isLoaded = true;
  session.isSignedIn = true;
  const onRecoverableError = vi.fn();
  let root!: ReturnType<typeof hydrateRoot>;

  try {
    await act(async () => {
      root = hydrateRoot(container, controls, { onRecoverableError });
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Account menu" }),
      ).toBeVisible(),
    );
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

test("mobile menu focuses Browse, dismisses with Escape, and restores its trigger", async () => {
  const user = userEvent.setup();
  render(navigation(false));
  const trigger = screen.getByRole("button", { name: "Open navigation" });
  await user.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Mobile navigation" });
  const browse = dialog.querySelector('a[href="/browse"]');

  expect(browse).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Mobile navigation" }),
    ).not.toBeInTheDocument(),
  );
  await waitFor(() => expect(trigger).toHaveFocus());
});

test("hiding navigation releases the modal and does not reopen it on return", async () => {
  const { Activity } = await import("react");
  const scene = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>{navigation(false)}</Activity>
  );
  const { rerender } = render(scene("visible"));
  await userEvent.click(
    screen.getByRole("button", { name: "Open navigation" }),
  );
  expect(
    screen.getByRole("dialog", { name: "Mobile navigation" }),
  ).toBeVisible();
  rerender(scene("hidden"));
  rerender(scene("visible"));
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Mobile navigation" }),
    ).not.toBeInTheDocument(),
  );
  expect(
    screen.getByRole("button", { name: "Open navigation" }),
  ).toHaveAttribute("aria-expanded", "false");
});

test("mobile search replaces the header and retains unsubmitted input on reopening", async () => {
  const user = userEvent.setup();
  render(<NavigationGuard>{navigation(false, true)}</NavigationGuard>);
  await user.click(screen.getByRole("button", { name: "Open search" }));
  const input = screen.getByRole("textbox", {
    name: "Search playgrounds and users",
  });
  expect(input).toHaveFocus();
  expect(
    screen.queryByRole("dialog", { name: "Search" }),
  ).not.toBeInTheDocument();
  await user.type(input, "concept");
  await user.click(screen.getByRole("combobox", { name: "Search scope" }));
  await user.click(screen.getByRole("option", { name: "Title" }));
  await waitFor(() =>
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument(),
  );
  await user.click(screen.getByRole("button", { name: "Back from search" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Open search" })).toHaveFocus(),
  );
  await user.click(screen.getByRole("button", { name: "Open search" }));
  expect(input).toHaveValue("concept");
  expect(
    screen.getByRole("combobox", { name: "Search scope" }),
  ).toHaveTextContent("Title");
});

test("search submits explicitly with existing filters and resets pagination", async () => {
  route.pathname = "/search";
  route.params =
    "q=old&scope=all&language=cpp&tags=algorithms&sort=updated&page=3";
  const user = userEvent.setup();
  render(<NavigationGuard>{navigation(false, true)}</NavigationGuard>);
  await user.click(screen.getByRole("button", { name: "Open search" }));
  const input = screen.getByRole("textbox", {
    name: "Search playgrounds and users",
  });
  await user.clear(input);
  await user.type(input, "  concepts  ");
  await user.click(screen.getByRole("combobox", { name: "Search scope" }));
  await user.click(screen.getByRole("option", { name: "Title" }));
  await waitFor(() =>
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument(),
  );
  expect(route.push).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Submit search" }));
  await waitFor(() =>
    expect(route.push).toHaveBeenCalledWith(
      "/search?q=concepts&scope=title&language=cpp&tags=algorithms&sort=updated",
    ),
  );
  expect(
    screen.queryByRole("button", { name: "Back from search" }),
  ).not.toBeInTheDocument();
});

test("navigation resets unsubmitted search to the new URL", async () => {
  const user = userEvent.setup();
  const scene = () => (
    <NavigationGuard>{navigation(false, true)}</NavigationGuard>
  );
  const { rerender } = render(scene());
  await user.click(screen.getByRole("button", { name: "Open search" }));
  await user.type(screen.getByRole("textbox"), "unsent");
  route.pathname = "/search";
  route.params = "q=from-url&scope=tags";
  rerender(scene());
  expect(
    screen.queryByRole("button", { name: "Back from search" }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Open search" }));
  expect(screen.getByRole("textbox")).toHaveValue("from-url");
  expect(
    screen.getByRole("combobox", { name: "Search scope" }),
  ).toHaveTextContent("Tags");
});

test.each([true, false])(
  "landing navigation shows Dashboard only when signed in (%s)",
  async (signedIn) => {
    route.pathname = "/";
    render(navigation(signedIn));
    expect(Boolean(screen.queryByRole("link", { name: "Dashboard" }))).toBe(
      signedIn,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Open navigation" }),
    );
    expect(Boolean(screen.queryByRole("link", { name: "Dashboard" }))).toBe(
      signedIn,
    );
  },
);
