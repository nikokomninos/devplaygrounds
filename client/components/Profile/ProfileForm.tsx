"use client";

import { useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Dialog from "@/components/Common/Dialog";
import { Button } from "@/components/ui/button";
import Spinner from "@/components/Common/Spinner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "next/navigation";
import type { CurrentUser } from "@/lib/profiles";
import { saveProfile, type ProfileFormErrors } from "@/lib/profile-form";

interface ProfileFormProps {
  profile: CurrentUser;
}

export default function ProfileForm({ profile }: ProfileFormProps) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [signedOut, setSignedOut] = useState(false);
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [bio, setBio] = useState(profile.bio);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current) return;

    submitting.current = true;
    setPending(true);
    setErrors({});
    setSignedOut(false);
    const result = await saveProfile("/api/me", "PATCH", {
      display_name: displayName,
      bio,
    });

    setErrors(result.errors);
    setSignedOut(Boolean(result.signedOut));
    submitting.current = false;
    setPending(false);

    if (result.profile) {
      router.replace(`/users/${result.profile.username}`);
      router.refresh();
    }
  }

  return (
    <motion.form
      onSubmit={handleSubmit}
      aria-busy={pending}
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.15 }}
    >
      <fieldset disabled={pending} className="space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="profile-username"
            className="block text-sm font-medium"
          >
            Username
          </label>
          <Input
            id="profile-username"
            value={profile.username ?? ""}
            readOnly
            className="w-full bg-muted"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="display-name" className="block text-sm font-medium">
            Display name
          </label>
          <Input
            id="display-name"
            name="display_name"
            maxLength={80}
            autoComplete="nickname"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            aria-invalid={Boolean(errors.display_name)}
            aria-describedby={
              errors.display_name ? "display-name-error" : undefined
            }
            className="w-full"
          />
          {errors.display_name && (
            <p
              id="display-name-error"
              role="alert"
              className="rounded-md bg-destructive px-3 py-2 text-sm text-destructive-foreground"
            >
              {errors.display_name}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <label htmlFor="bio" className="block text-sm font-medium">
            Bio
          </label>
          <Textarea
            id="bio"
            name="bio"
            maxLength={500}
            rows={5}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            aria-invalid={Boolean(errors.bio)}
            aria-describedby={errors.bio ? "bio-error" : undefined}
            className="w-full"
          />
          {errors.bio && (
            <p
              id="bio-error"
              role="alert"
              className="rounded-md bg-destructive px-3 py-2 text-sm text-destructive-foreground"
            >
              {errors.bio}
            </p>
          )}
        </div>
        <AnimatePresence>
          {errors.detail && (
            <Dialog
              title={signedOut ? "Sign-in required" : "Unable to save profile"}
              onDismiss={() =>
                setErrors((previous) => ({ ...previous, detail: undefined }))
              }
            >
              <p role="alert" className="text-sm">
                {errors.detail}
              </p>
              {signedOut && (
                <Link
                  href="/sign-in?redirect_url=%2Fsettings%2Fprofile"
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
        <div className="flex flex-wrap items-center gap-4">
          <Button
            type="submit"
            className="min-w-32"
            variant="constructive"
            aria-label={pending ? "Saving profile" : undefined}
          >
            {pending ? (
              <Spinner size={6} label="Saving profile" />
            ) : (
              "Save changes"
            )}
          </Button>
        </div>
      </fieldset>
    </motion.form>
  );
}
