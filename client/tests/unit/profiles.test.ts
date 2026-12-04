// @vitest-environment node
import { expect, test, vi } from "vitest";
import { profile } from "../fixtures/profiles";
import { forwardToDjango } from "@/lib/server/django";
import {
  getCurrentProfile,
  getPublicProfile,
  requireProfile,
  requireOnboardedProfile,
} from "@/lib/server/profiles";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/django", () => ({ forwardToDjango: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  notFound: () => {
    throw new Error("not-found");
  },
}));

test("protected reads distinguish signed-out, incomplete, complete, and unavailable profiles", async () => {
  vi.mocked(forwardToDjango).mockResolvedValue(
    Response.json({}, { status: 401 }),
  );

  expect(await getCurrentProfile()).toBeNull();
  await expect(requireProfile("/settings/profile")).rejects.toThrow(
    "redirect:/sign-in?redirect_url=%2Fsettings%2Fprofile",
  );

  vi.mocked(forwardToDjango).mockResolvedValue(
    Response.json({ ...profile, username: null, onboarding_complete: false }),
  );

  await expect(requireOnboardedProfile("/dashboard")).rejects.toThrow(
    "redirect:/onboarding",
  );

  vi.mocked(forwardToDjango).mockResolvedValue(Response.json(profile));
  expect(await requireOnboardedProfile("/dashboard")).toEqual(profile);
  vi.mocked(forwardToDjango).mockResolvedValue(
    Response.json({}, { status: 502 }),
  );

  await expect(requireProfile("/profile")).rejects.toThrow(
    "Unable to load your profile",
  );
});

test("public reads encode usernames, disable caching, and distinguish missing profiles from outages", async () => {
  vi.stubEnv("API_URL", "http://backend");
  const fetch = vi.fn().mockResolvedValue(Response.json(profile));
  vi.stubGlobal("fetch", fetch);
  expect(await getPublicProfile("alice/test")).toEqual(profile);
  expect(fetch).toHaveBeenCalledWith(
    "http://backend/api/users/alice%2Ftest",
    expect.objectContaining({ cache: "no-store" }),
  );

  fetch.mockResolvedValue(Response.json({}, { status: 404 }));
  await expect(getPublicProfile("missing")).rejects.toThrow("not-found");
  fetch.mockResolvedValue(Response.json({}, { status: 503 }));
  await expect(getPublicProfile("alice")).rejects.toThrow(
    "Unable to load this profile",
  );
});

test("Create survives required onboarding while Dashboard keeps ordinary onboarding", async () => {
  vi.mocked(forwardToDjango).mockResolvedValue(
    Response.json({ ...profile, username: null, onboarding_complete: false }),
  );

  await expect(requireOnboardedProfile("/playgrounds/new")).rejects.toThrow(
    "redirect:/onboarding?returnTo=%2Fplaygrounds%2Fnew",
  );
});

test("onboarding accepts internal destinations and rejects external URLs and auth loops", async () => {
  const { onboardingDestination } = await import("@/lib/profiles");

  expect(onboardingDestination("/playgrounds/new")).toBe("/playgrounds/new");
  expect(onboardingDestination("/browse?sort=newest")).toBe(
    "/browse?sort=newest",
  );

  for (const unsafe of [
    undefined,
    ["/playgrounds/new"],
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "/%2f%2fexample.com",
    "/\n/example.com",
    "/onboarding",
    "/sign-in",
    "/foo/../onboarding",
    "/",
  ]) {
    expect(onboardingDestination(unsafe)).toBe("/dashboard");
  }
});
