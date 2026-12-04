import "server-only";

import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { CurrentUser, PublicProfile } from "@/lib/profiles";
import { forwardToDjango } from "./django";

export const getCurrentProfile = cache(
  async (): Promise<CurrentUser | null> => {
    const response = await forwardToDjango("/api/me", "GET");

    if (response.status === 401) return null;

    if (!response.ok) throw new Error("Unable to load your profile.");

    return response.json();
  },
);

export async function requireProfile(returnTo: string) {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent(returnTo)}`);
  }

  return profile;
}

export async function requireOnboardedProfile(returnTo: string) {
  const profile = await requireProfile(returnTo);

  if (!profile.onboarding_complete) {
    const destination =
      returnTo === "/dashboard"
        ? "/onboarding"
        : `/onboarding?returnTo=${encodeURIComponent(returnTo)}`;

    redirect(destination);
  }

  return profile;
}

export async function getPublicProfile(
  username: string,
): Promise<PublicProfile> {
  const response = await getPublicProfileResponse(username);

  if (response.status === 404) notFound();

  if (!response.ok) throw new Error("Unable to load this profile.");

  return response.json();
}

/** Anonymous profile response shared by page and metadata error handling. */
export async function getPublicProfileResponse(username: string) {
  return fetch(
    `${process.env.API_URL}/api/users/${encodeURIComponent(username)}`,
    { cache: "no-store", signal: AbortSignal.timeout(10_000) },
  );
}
