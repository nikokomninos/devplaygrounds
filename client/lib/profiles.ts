export interface PublicProfile {
  avatar_url: string | null;
  username: string;
  display_name: string;
  bio: string;
  created_at: string;
}

export interface CurrentUser extends Omit<
  PublicProfile,
  "username" | "avatar_url"
> {
  id: number;
  username: string | null;
  updated_at: string;
  onboarding_complete: boolean;
}

/** Keeps onboarding returns on this site and out of authentication loops. */
export function onboardingDestination(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\s]|%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)
  )
    return "/dashboard";

  try {
    const url = new URL(value, "https://internal.invalid");
    const path = decodeURIComponent(url.pathname);

    if (
      url.origin !== "https://internal.invalid" ||
      path === "/" ||
      /^\/(?:onboarding|sign-in|sign-up)(?:\/|$)/.test(path)
    )
      return "/dashboard";

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/dashboard";
  }
}
