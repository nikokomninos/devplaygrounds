"use client";

/** Warns before leaving unsaved edits, including links mounted outside React. */

import { useConfirmation } from "./use-confirmation";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const GuardContext = createContext<{
  setDirty: (dirty: boolean) => void;
  allowNavigation: () => void;
  confirmNavigation: (returnFocus?: HTMLElement | null) => Promise<boolean>;
} | null>(null);

export function useNavigationGuard() {
  const guard = useContext(GuardContext);

  if (!guard) throw new Error("NavigationGuard is required.");

  return guard;
}

export default function NavigationGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const { confirm, confirmation } = useConfirmation();
  const [dirty, setDirty] = useState(false);
  const bypass = useRef(false);
  const allowNavigation = useCallback(() => {
    bypass.current = true;
    setDirty(false);
  }, []);

  const confirmNavigation = useCallback(
    async (returnFocus?: HTMLElement | null) => {
      if (!dirty) return true;

      const accepted = await confirm(
        "You have unsaved changes. Leave without saving?",
        { returnFocus },
      );

      if (accepted) bypass.current = true;

      return accepted;
    },
    [dirty, confirm],
  );

  const context = useMemo(
    () => ({ setDirty, allowNavigation, confirmNavigation }),
    [allowNavigation, confirmNavigation],
  );

  useEffect(() => {
    if (!dirty) return;

    bypass.current = false;

    function beforeUnload(event: BeforeUnloadEvent) {
      if (bypass.current) return;

      event.preventDefault();
      event.returnValue = "";
    }

    function pageShow() {
      bypass.current = false;
    }

    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("pageshow", pageShow);

    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("pageshow", pageShow);
    };
  }, [dirty]);

  useEffect(() => {
    const isEditor = (path: string) =>
      /^\/playgrounds\/(?:new|[^/]+\/edit)\/?$/.test(path);

    function navigate(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;

      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;

      if (
        !(link instanceof HTMLAnchorElement) ||
        (link.target && link.target !== "_self") ||
        link.hasAttribute("download")
      )
        return;

      const destination = new URL(link.href);

      if (
        destination.origin !== location.origin ||
        destination.href === location.href
      )
        return;

      if (
        destination.pathname === location.pathname &&
        destination.search === location.search
      )
        return;

      // A separate editor document lets Back/Forward use the native unload warning.
      const documentBoundary =
        isEditor(location.pathname) || isEditor(destination.pathname);

      if (!dirty && !documentBoundary) return;

      event.preventDefault();
      event.stopPropagation();

      if (!dirty) {
        location.assign(destination.href);

        return;
      }

      // Mobile links disappear when the menu closes; cancel returns to its trigger.
      const returnFocus = document.querySelector<HTMLElement>(
        'button[aria-controls="mobile-navigation"][data-state="open"]',
      );

      void confirmNavigation(returnFocus).then((accepted) => {
        if (!accepted) return;

        bypass.current = true;
        location.assign(destination.href);
      });
    }

    // Includes links mounted by external menus outside this React tree.
    document.addEventListener("click", navigate, true);

    return () => document.removeEventListener("click", navigate, true);
  }, [dirty, confirmNavigation]);

  return (
    <GuardContext.Provider value={context}>
      {children}
      {confirmation}
    </GuardContext.Provider>
  );
}
