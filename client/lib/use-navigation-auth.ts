"use client";

import { useSyncExternalStore } from "react";
import { useAuth } from "@clerk/nextjs";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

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
