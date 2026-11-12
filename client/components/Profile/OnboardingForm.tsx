"use client";

import { useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import Spinner from "@/components/Common/Spinner";
import { Input } from "@/components/ui/input";
import { Icon } from "@iconify/react/offline";
import userIcon from "@iconify-icons/tabler/user";
import { useRouter } from "next/navigation";
import { saveProfile, type ProfileFormErrors } from "@/lib/profile-form";

export default function OnboardingForm() {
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
      router.replace("/dashboard");
      router.refresh();
    } else {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <section className="flex min-h-[45svh] w-full max-w-sm flex-col justify-center gap-10">
      <h1 className="text-2xl font-semibold tracking-tight">
        Choose your username
      </h1>
      <form onSubmit={handleSubmit} aria-busy={pending}>
        <fieldset disabled={pending} className="space-y-6">
          <div className="space-y-2">
            <label htmlFor="username" className="block text-sm font-medium">
              Username
            </label>
            <div className="relative">
              <Icon
                icon={userIcon}
                width={16}
                height={16}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground"
              />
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
                aria-describedby={
                  errors.username ? "username-error" : undefined
                }
                className="w-full pl-10"
              />
            </div>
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
          {errors.detail && (
            <p
              role="alert"
              className="rounded-md bg-destructive px-3 py-2 text-sm text-destructive-foreground"
            >
              {errors.detail}
            </p>
          )}
          {signedOut && (
            <Link
              href="/sign-in?redirect_url=%2Fonboarding"
              className="block text-sm underline underline-offset-4 transition-opacity duration-150 hover:opacity-85 focus-visible:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
            >
              Sign in
            </Link>
          )}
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
