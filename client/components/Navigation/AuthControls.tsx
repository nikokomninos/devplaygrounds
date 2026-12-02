"use client";

import { useEffect, useState } from "react";
import { useFocusScopeBranch } from "@radix-ui/react-focus-scope";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { UserButton } from "@clerk/nextjs";
import { Icon } from "@iconify/react/offline";
import loginIcon from "@iconify-icons/tabler/login";
import userIcon from "@iconify-icons/tabler/user";
import Link from "next/link";
import MobileNavEntry from "./MobileNavEntry";
import { useNavigationAuth } from "@/lib/use-navigation-auth";

interface AuthControlsProps {
  mobile?: boolean;
  initialSignedIn: boolean | null;
}

export default function AuthControls({
  mobile = false,
  initialSignedIn,
}: AuthControlsProps) {
  const [accountSurface, setAccountSurface] = useState<HTMLElement | null>(
    null,
  );
  useFocusScopeBranch(accountSurface);

  useEffect(() => {
    if (!mobile) return;

    // Clerk portals outside the modal; include its active surface in the focus boundary.
    const updateSurface = () =>
      setAccountSurface(
        document.querySelector<HTMLElement>(".cl-modalContent") ??
          document.querySelector<HTMLElement>(".cl-userButtonPopoverCard"),
      );
    const observer = new MutationObserver(updateSurface);
    observer.observe(document.body, { childList: true, subtree: true });
    updateSurface();

    return () => observer.disconnect();
  }, [mobile]);

  const { signedIn, ready } = useNavigationAuth(initialSignedIn);
  const reduceMotion = useReducedMotion();
  const loading = signedIn === null || (signedIn && !ready);
  const state = loading ? "loading" : signedIn ? "signed-in" : "signed-out";
  const placeholder = (
    <span
      role="status"
      aria-label="Loading account"
      className={`inline-block animate-pulse rounded-md bg-muted motion-reduce:animate-none ${mobile ? "size-10" : "size-7"}`}
    />
  );

  return (
    <div
      className={
        mobile
          ? "flex h-20 w-full items-center justify-center"
          : "flex size-7 shrink-0 items-center justify-center pointer-coarse:size-11"
      }
    >
      <AnimatePresence initial={false} mode="wait">
        <motion.div
          key={state}
          className="flex size-full items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.1 }}
        >
          {loading && placeholder}
          {signedIn === false &&
            (mobile ? (
              <MobileNavEntry href="/sign-in">Sign In</MobileNavEntry>
            ) : (
              <Link
                href="/sign-in"
                aria-label="Sign in"
                title="Sign in"
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:size-11"
              >
                <Icon
                  icon={loginIcon}
                  width={16}
                  height={16}
                  aria-hidden="true"
                />
              </Link>
            ))}
          {signedIn === true && ready && (
            <UserButton
              fallback={placeholder}
              userProfileProps={{
                appearance: {
                  elements: { modalBackdrop: "pointer-events-auto!" },
                },
              }}
              appearance={{
                options: { shimmer: false },
                elements: {
                  userButtonAvatarBox: mobile
                    ? "size-10! rounded-md!"
                    : "size-7! rounded-md!",
                  userButtonAvatarImage: "rounded-md!",
                  userButtonTrigger:
                    "cursor-pointer! min-h-7! min-w-7! rounded-md! bg-transparent! p-0! pointer-coarse:min-h-11! pointer-coarse:min-w-11! text-foreground! shadow-none! transition-opacity! duration-75! hover:bg-transparent! hover:opacity-85! focus-visible:opacity-85! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-ring! aria-expanded:bg-transparent! aria-expanded:opacity-85! aria-expanded:hover:bg-transparent! aria-expanded:hover:opacity-85! motion-reduce:transition-none!",
                  // The mobile avatar is centered; override Clerk's inline horizontal position.
                  userButtonPopoverCard: mobile
                    ? "pointer-events-auto! max-md:left-1/2! max-md:-translate-x-1/2"
                    : undefined,
                },
              }}
            >
              <UserButton.MenuItems>
                <UserButton.Link
                  label="My profile"
                  href="/profile"
                  labelIcon={
                    <Icon
                      icon={userIcon}
                      width={16}
                      height={16}
                      aria-hidden="true"
                    />
                  }
                />
                <UserButton.Link
                  label="Edit profile"
                  href="/settings/profile"
                  labelIcon={
                    <Icon
                      icon={userIcon}
                      width={16}
                      height={16}
                      aria-hidden="true"
                    />
                  }
                />
              </UserButton.MenuItems>
            </UserButton>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
