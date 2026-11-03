"use client";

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
  const [dirty, setDirty] = useState(false);
  const bypass = useRef(false);
  const allowNavigation = useCallback(() => {
    bypass.current = true;
    setDirty(false);
  }, []);
  const context = useMemo(
    () => ({ setDirty, allowNavigation }),
    [allowNavigation],
  );
  useEffect(() => {
    if (!dirty) return;
    bypass.current = false;
    function beforeUnload(event: BeforeUnloadEvent) {
      if (bypass.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);

  return (
    <GuardContext.Provider value={context}>
      <div
        className="contents"
        onClickCapture={(event) => {
          if (
            !dirty ||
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
            link.target === "_blank" ||
            link.hasAttribute("download")
          )
            return;
          const destination = new URL(link.href);
          if (
            destination.origin !== window.location.origin ||
            destination.href === window.location.href
          )
            return;
          if (
            !window.confirm("You have unsaved changes. Leave without saving?")
          ) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        {children}
      </div>
    </GuardContext.Provider>
  );
}
