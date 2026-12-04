import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import ProfileForm from "@/components/Profile/ProfileForm";
import OnboardingForm from "@/components/Profile/OnboardingForm";
import { profile } from "../fixtures/profiles";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

test("profile editing preserves input on failure, redirects on success, and allows saving again", async () => {
  const user = userEvent.setup();
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ bio: ["Too long."] }, { status: 400 }));

  vi.stubGlobal("fetch", fetch);
  render(<ProfileForm profile={profile} />);
  expect(screen.getByLabelText("Username")).toHaveAttribute("readonly");
  expect(screen.getByLabelText("Display name")).toHaveAttribute(
    "maxlength",
    "80",
  );

  expect(screen.getByLabelText("Bio")).toHaveAttribute("maxlength", "500");
  await user.clear(screen.getByLabelText("Bio"));
  await user.type(screen.getByLabelText("Bio"), "Updated bio");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Too long.");
  expect(screen.getByLabelText("Bio")).toHaveValue("Updated bio");
  expect(router.replace).not.toHaveBeenCalled();
  fetch.mockImplementation(async () => Response.json(profile));

  for (let attempt = 1; attempt <= 2; attempt++) {
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(attempt));
    expect(router.replace).toHaveBeenLastCalledWith("/users/alice");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  }

  expect(router.refresh).toHaveBeenCalledTimes(2);
  expect(fetch).toHaveBeenLastCalledWith(
    "/api/me",
    expect.objectContaining({
      body: JSON.stringify({ display_name: "Alice", bio: "Updated bio" }),
    }),
  );
});

test("pending saves disable the form until the response arrives", async () => {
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

  render(<ProfileForm profile={profile} />);
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(screen.getByLabelText("Bio")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Saving profile" })).toBeDisabled();
  finish(Response.json({}, { status: 401 }));
  expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/sign-in?redirect_url=%2Fsettings%2Fprofile",
  );

  expect(screen.getByLabelText("Bio")).toBeEnabled();
});

test("onboarding retries validation failures and navigates only after claiming a username", async () => {
  const user = userEvent.setup();
  const fetch = vi
    .fn()
    .mockResolvedValue(
      Response.json({ username: ["Unavailable."] }, { status: 400 }),
    );

  vi.stubGlobal("fetch", fetch);
  render(<OnboardingForm />);
  await user.type(screen.getByLabelText("Username"), "alice");
  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Unavailable.");
  expect(router.replace).not.toHaveBeenCalled();
  fetch.mockResolvedValue(Response.json(profile));
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() =>
    expect(router.replace).toHaveBeenCalledWith("/dashboard"),
  );

  expect(fetch).toHaveBeenLastCalledWith(
    "/api/auth/onboarding",
    expect.objectContaining({ method: "POST", body: '{"username":"alice"}' }),
  );
});

test("onboarding returns to Create after a successful claim", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(profile)));
  render(<OnboardingForm returnTo="/playgrounds/new" />);

  await userEvent.type(screen.getByLabelText("Username"), "alice");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));

  await waitFor(() =>
    expect(router.replace).toHaveBeenCalledWith("/playgrounds/new"),
  );
});

test("an expired onboarding session preserves Create through signing in again", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({}, { status: 401 })),
  );
  render(<OnboardingForm returnTo="/playgrounds/new" />);

  await userEvent.type(screen.getByLabelText("Username"), "alice");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));

  expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/sign-in?redirect_url=%2Fonboarding%3FreturnTo%3D%252Fplaygrounds%252Fnew",
  );
  expect(router.replace).not.toHaveBeenCalled();
});
