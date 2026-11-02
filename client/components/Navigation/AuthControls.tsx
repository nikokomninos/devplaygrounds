"use client";

import { Show, UserButton } from "@clerk/nextjs";
import { LucideLogIn } from "lucide-react";
import Link from "next/link";
import MobileNavEntry from "./MobileNavEntry";

interface AuthControlsProps {
  mobile?: boolean;
}

export default function AuthControls({ mobile = false }: AuthControlsProps) {
  return (
    <>
      <Show when="signed-out">
        {mobile ? (
          <MobileNavEntry href="/sign-in">Sign In</MobileNavEntry>
        ) : (
          <Link
            href="/sign-in"
            aria-label="Sign in"
            title="Sign in"
            className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
          >
            <LucideLogIn size={16} aria-hidden="true" />
          </Link>
        )}
      </Show>
      <Show when="signed-in">
        <div className={mobile ? "mt-6 flex justify-center" : undefined}>
          <UserButton
            appearance={{
              elements: {
                userButtonAvatarBox: mobile
                  ? "size-10! rounded-md!"
                  : "size-7! rounded-md!",
                userButtonAvatarImage: "rounded-md!",
                userButtonTrigger: "rounded-md!",
                // The mobile avatar is centered; override Clerk's inline horizontal position.
                userButtonPopoverCard: mobile
                  ? "max-md:left-1/2! max-md:-translate-x-1/2"
                  : undefined,
              },
            }}
          />
        </div>
      </Show>
    </>
  );
}
