"use client";

import { useSyncExternalStore } from "react";
import { useAuth } from "@clerk/nextjs";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

/**
 * Keeps server navigation visible until Clerk is ready, then follows session changes.
 * The hydration snapshot prevents a mismatch when Clerk loads before React hydrates.
 */
export function useNavigationAuth(initialSignedIn: boolean | null) {
  const { isLoaded, isSignedIn } = useAuth();
  // Preserve the server markup during hydration, even if Clerk is already ready.
  const hydrated = useSyncExternalStore(
    subscribe,
    clientSnapshot,
    serverSnapshot,
  );

  const ready = hydrated && isLoaded;

  return {
    signedIn: ready ? Boolean(isSignedIn) : initialSignedIn,
    ready,
  };
}
