"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { flushSync } from "react-dom";
import { motion, useAnimationControls, useReducedMotion } from "motion/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@iconify/react/offline";
import searchIcon from "@iconify-icons/tabler/search";
import arrowLeftIcon from "@iconify-icons/tabler/arrow-left";
import { useNavigationGuard } from "@/components/Common/NavigationGuard";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";

interface MobileSearchState {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  input: RefObject<HTMLInputElement | null>;
  trigger: RefObject<HTMLButtonElement | null>;
  openSearch: () => void;
  closeSearch: () => void;
}

/** Coordinates the single search form with the normal header and mobile menu. */
export const MobileSearchContext = createContext<MobileSearchState | null>(
  null,
);

/** Keeps unsent input on the current page and submits through the navigation guard. */
export default function NavigationSearch() {
  const mobile = useContext(MobileSearchContext);

  if (!mobile) throw new Error("TopNavClient is required.");

  const { open, setOpen, input, trigger, openSearch, closeSearch } = mobile;
  const reduceMotion = useReducedMotion();
  const animation = useAnimationControls();
  const closing = useRef(false);
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const { confirmNavigation } = useNavigationGuard();
  const form = useRef<HTMLFormElement>(null);
  const pending = useRef(false);
  const scopeExpanded = useRef(false);
  const url = `${pathname}?${params}`;
  const searching = pathname === "/search";
  const selected = searching ? (params.get("scope") ?? "all") : "all";
  const initial = {
    url,
    query: searching ? (params.get("q") ?? "") : "",
    scope: ["all", "title", "tags", "users"].includes(selected)
      ? selected
      : "all",
  };
  const [draft, setDraft] = useState(initial);

  if (draft.url !== url) setDraft(initial);

  useLayoutEffect(
    () => () => {
      setOpen(false);
      // Activity preserves component state; revisiting a page starts from its URL.
      setDraft({ url: "", query: "", scope: "all" });
    },
    [url, setOpen],
  );

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    function resize() {
      if (!desktop.matches || !open) return;

      const ownsFocus = form.current?.contains(document.activeElement);
      flushSync(() => setOpen(false));

      if (ownsFocus) input.current?.focus({ preventScroll: true });
    }

    desktop.addEventListener("change", resize);

    return () => desktop.removeEventListener("change", resize);
  }, [open, setOpen, input]);

  const dismiss = useCallback(async () => {
    if (closing.current) return;

    closing.current = true;
    await animation.start({
      opacity: 0,
      transition: { duration: reduceMotion ? 0 : 0.075 },
    });

    if (form.current?.closest("[data-mobile-search-open]")) closeSearch();

    animation.set({ opacity: 1 });
    closing.current = false;
  }, [animation, reduceMotion, closeSearch]);

  useEffect(() => {
    closing.current = false;
    animation.set({ opacity: 1 });

    if (open)
      void animation.start({
        opacity: [0, 1],
        transition: { duration: reduceMotion ? 0 : 0.075 },
      });

    return () => animation.stop();
  }, [open, animation, reduceMotion]);

  useEffect(() => {
    if (!open) return;

    function escape(event: KeyboardEvent) {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector('[role="alertdialog"], [role="dialog"]')
      )
        return;

      // Let the native picker consume its first Escape before closing search.
      if (scopeExpanded.current) {
        scopeExpanded.current = false;

        return;
      }

      event.preventDefault();
      void dismiss();
    }

    document.addEventListener("keydown", escape);

    return () => document.removeEventListener("keydown", escape);
  }, [open, dismiss]);

  async function search() {
    if (pending.current) return;

    pending.current = true;
    const q = draft.query.trim();
    const next = new URLSearchParams(searching ? params.toString() : "");
    next.set("q", q);
    next.set("scope", draft.scope);
    next.delete("page");

    try {
      if (!(await confirmNavigation(input.current))) return;

      if (open)
        await animation.start({
          opacity: 0,
          transition: { duration: reduceMotion ? 0 : 0.075 },
        });

      input.current?.blur();
      setOpen(false);
      animation.set({ opacity: 1 });
      const destination = q ? `/search?${next}` : "/browse";

      if (/^\/playgrounds\/(?:new|[^/]+\/edit)\/?$/.test(pathname)) {
        location.assign(destination);
      } else {
        router.push(destination);
      }
    } finally {
      pending.current = false;
    }
  }

  return (
    <>
      <motion.form
        ref={form}
        initial={false}
        animate={animation}
        // Keep Firefox on Motion's JS path for the closing fade.
        onUpdate={() => undefined}
        role="search"
        aria-label="Public search"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
        className={
          open
            ? "flex w-full min-w-0 items-center gap-2"
            : "mx-auto hidden w-full max-w-md min-w-0 items-center rounded-full border border-input bg-background px-3 text-foreground transition-shadow duration-150 focus-within:ring-2 focus-within:ring-ring motion-reduce:transition-none md:flex"
        }
      >
        {open && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back from search"
            className="size-11 pointer-coarse:size-11 [&_svg]:size-5"
            onClick={() => void dismiss()}
          >
            <Icon icon={arrowLeftIcon} width={20} aria-hidden="true" />
          </Button>
        )}
        <div
          className={
            open
              ? "flex min-w-0 flex-1 items-center rounded-full border border-input bg-background px-2 text-foreground transition-shadow duration-150 focus-within:ring-1 focus-within:ring-ring motion-reduce:transition-none"
              : "contents"
          }
        >
          <input
            ref={input}
            name="q"
            enterKeyHint="search"
            aria-label="Search playgrounds and users"
            placeholder="Search playgrounds and users"
            value={draft.query}
            onChange={(event) =>
              setDraft({ ...draft, query: event.target.value })
            }
            className={
              open
                ? "h-11 min-w-0 flex-1 bg-transparent px-1 text-sm outline-none"
                : "h-8 min-w-0 flex-1 bg-transparent text-sm outline-none"
            }
          />
          <label className="contents">
            <span className="sr-only">Scope</span>
            <NativeSelect
              name="scope"
              aria-label="Search scope"
              value={draft.scope}
              onPointerDown={() => {
                scopeExpanded.current = !scopeExpanded.current;
              }}
              onKeyDown={(event) => {
                if (
                  event.key === " " ||
                  event.key === "Enter" ||
                  (event.altKey && event.key === "ArrowDown")
                )
                  scopeExpanded.current = true;
              }}
              onKeyUp={(event) => {
                if (event.key === "Escape") scopeExpanded.current = false;
              }}
              onBlur={() => {
                scopeExpanded.current = false;
              }}
              onChange={(event) => {
                scopeExpanded.current = false;
                setDraft({ ...draft, scope: event.target.value });
              }}
              className={
                open
                  ? "h-8 max-w-20 pointer-coarse:h-8"
                  : "h-6 max-w-20 pointer-coarse:h-8"
              }
            >
              <option value="all">All</option>
              <option value="title">Title</option>
              <option value="tags">Tags</option>
              <option value="users">Users</option>
            </NativeSelect>
          </label>
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            aria-label="Submit search"
            className={
              open
                ? "size-11 rounded-full pointer-coarse:size-11 [&_svg]:size-5"
                : "ml-2 h-7 w-7 rounded-full [&_svg]:size-3.5"
            }
          >
            <Icon icon={searchIcon} width={open ? 20 : 14} aria-hidden="true" />
          </Button>
        </div>
      </motion.form>
      {!open && (
        <Button
          ref={trigger}
          variant="ghost"
          size="icon"
          aria-label="Open search"
          className="size-11 md:hidden pointer-coarse:size-11 [&_svg]:size-5"
          onClick={openSearch}
        >
          <Icon icon={searchIcon} width={20} aria-hidden="true" />
        </Button>
      )}
    </>
  );
}
