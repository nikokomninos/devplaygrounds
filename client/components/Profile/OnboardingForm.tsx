"use client";

import { useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { AnimatePresence } from "motion/react";
import Dialog from "@/components/Common/Dialog";
import { Button } from "@/components/ui/button";
import Spinner from "@/components/Common/Spinner";
import { Input } from "@/components/ui/input";
import { useRouter } from "next/navigation";
import { saveProfile, type ProfileFormErrors } from "@/lib/profile-form";

export default function OnboardingForm({
  returnTo = "/dashboard",
}: {
  returnTo?: string;
}) {
  const router = useRouter();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [signedOut, setSignedOut] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current) return;

    const values = new FormData(event.currentTarget);
    submitting.current = true;
    setPending(true);
    setErrors({});
    setSignedOut(false);
    const result = await saveProfile("/api/auth/onboarding", "POST", {
      username: String(values.get("username") ?? ""),
    });

    setErrors(result.errors);
    setSignedOut(Boolean(result.signedOut));

    if (result.profile) {
      router.replace(returnTo);
      router.refresh();
    } else {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <section className="flex min-h-[45svh] w-full max-w-sm flex-col justify-center gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        Choose your username
      </h1>
      <form onSubmit={handleSubmit} aria-busy={pending}>
        <fieldset disabled={pending} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="username" className="block text-sm font-medium">
              Username
            </label>
            <Input
              id="username"
              name="username"
              required
              minLength={3}
              maxLength={30}
              pattern="[A-Za-z0-9_]{3,30}"
              title="Use 3–30 letters, digits, or underscores."
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={Boolean(errors.username)}
              aria-describedby={errors.username ? "username-error" : undefined}
              className="w-full"
            />
            {errors.username && (
              <p
                id="username-error"
                role="alert"
                className="rounded-md bg-destructive px-3 py-2 text-sm text-destructive-foreground"
              >
                {errors.username}
              </p>
            )}
          </div>
          <AnimatePresence>
            {errors.detail && (
              <Dialog
                title={
                  signedOut ? "Sign-in required" : "Unable to save username"
                }
                onDismiss={() =>
                  setErrors((previous) => ({ ...previous, detail: undefined }))
                }
              >
                <p role="alert" className="text-sm">
                  {errors.detail}
                </p>
                {signedOut && (
                  <Link
                    href={`/sign-in?redirect_url=${encodeURIComponent(`/onboarding?returnTo=${encodeURIComponent(returnTo)}`)}`}
                    className="block text-sm underline underline-offset-4 transition-opacity duration-150 hover:opacity-85 focus-visible:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
                  >
                    Sign in
                  </Link>
                )}
                <div className="flex justify-end">
                  <Button
                    onClick={() =>
                      setErrors((previous) => ({
                        ...previous,
                        detail: undefined,
                      }))
                    }
                  >
                    Close
                  </Button>
                </div>
              </Dialog>
            )}
          </AnimatePresence>
          <Button
            type="submit"
            className="w-full"
            aria-label={pending ? "Saving username" : undefined}
          >
            {pending ? (
              <Spinner size={6} label="Saving username" />
            ) : (
              "Continue"
            )}
          </Button>
        </fieldset>
      </form>
    </section>
  );
}
