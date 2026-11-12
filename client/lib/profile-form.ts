import type { CurrentUser } from "./profiles";

export interface ProfileFormErrors {
  username?: string;
  display_name?: string;
  bio?: string;
  detail?: string;
}

interface ProfileSaveResult {
  profile?: CurrentUser;
  errors: ProfileFormErrors;
  signedOut?: boolean;
}

export async function saveProfile(
  path: "/api/me" | "/api/auth/onboarding",
  method: "PATCH" | "POST",
  values: Record<string, string>,
): Promise<ProfileSaveResult> {
  try {
    const response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });

    if (response.status === 401) {
      return { errors: { detail: "Sign in to continue." }, signedOut: true };
    }

    const data = await response.json();

    if (response.ok) return { profile: data, errors: {} };

    if (response.status !== 400) {
      return { errors: { detail: "Unable to save. Try again." } };
    }

    const errors: ProfileFormErrors = {};

    for (const field of [
      "username",
      "display_name",
      "bio",
      "detail",
    ] as const) {
      const message = data[field];

      if (typeof message === "string") errors[field] = message;
      else if (Array.isArray(message)) errors[field] = message.join(" ");
    }

    if (!Object.keys(errors).length)
      errors.detail = "Unable to save. Check your fields.";

    return { errors };
  } catch {
    return {
      errors: {
        detail: "Unable to save. Check your connection and try again.",
      },
    };
  }
}
