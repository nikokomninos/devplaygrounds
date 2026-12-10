"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { MobileSearchContext } from "./NavigationSearch";
import { Button } from "@/components/ui/button";
import searchIcon from "@iconify-icons/tabler/search";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useTheme } from "next-themes";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Icon } from "@iconify/react/offline";
import brandGithubIcon from "@iconify-icons/tabler/brand-github";
import menu2Icon from "@iconify-icons/tabler/menu-2";
import Logo from "./Logo";
import ThemeMenu from "./ThemeMenu";
import MobileNavDropdown from "./MobileNavDropdown";
import TopNavEntry from "./TopNavEntry";
import MobileNavEntry from "./MobileNavEntry";

interface TopNavClientProps {
  search: ReactNode;
  dashboard: ReactNode;
  account: ReactNode;
  mobileDashboard: ReactNode;
  mobileAccount: ReactNode;
}

/** Keeps mobile navigation modal while preserving the desktop header and nested overlays. */
export default function TopNavClient({
  search,
  dashboard,
  account,
  mobileDashboard,
  mobileAccount,
}: TopNavClientProps) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [mobileSearchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const landing = pathname === "/";
  const searchOpen = !landing && mobileSearchOpen;
  const [generation, setGeneration] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(true);
  const mobileMenu = useRef<HTMLDivElement>(null);
  const { theme, setTheme } = useTheme();
  const reduceMotion = useReducedMotion();

  const openSearch = useCallback(() => {
    // Finish modal cleanup during the tap so mobile browsers can focus the input.
    restoreFocus.current = false;
    flushSync(() => {
      setIsMobileOpen(false);
      setGeneration((value) => value + 1);
      setSearchOpen(true);
    });
    searchInput.current?.focus({ preventScroll: true });
  }, []);
  const closeSearch = useCallback(() => {
    flushSync(() => setSearchOpen(false));
    searchTrigger.current?.focus({ preventScroll: true });
  }, []);

  // Route changes and React Activity must not leave a hidden modal active.
  useLayoutEffect(
    () => () => {
      restoreFocus.current = false;
      setIsMobileOpen(false);
      // Activity can suspend exits; discard them before navigation becomes visible again.
      setGeneration((value) => value + 1);
    },
    [pathname],
  );

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) setIsMobileOpen(false);
    };

    desktop.addEventListener("change", closeOnDesktop);

    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    if (!isMobileOpen) return;

    // Capture also covers account links and links intercepted by the navigation guard.
    function closeOnLink(event: MouseEvent) {
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;

      if (link instanceof HTMLAnchorElement) {
        restoreFocus.current = link.href === location.href;
        setIsMobileOpen(false);
      }
    }

    document.addEventListener("click", closeOnLink, true);

    return () => document.removeEventListener("click", closeOnLink, true);
  }, [isMobileOpen]);

  const githubLink = (
    <a
      href="https://github.com/nikokomninos/devplaygrounds"
      aria-label="View project on GitHub"
      target="_blank"
      rel="noopener noreferrer"
      className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:size-8"
    >
      <Icon icon={brandGithubIcon} width={16} height={16} aria-hidden="true" />
    </a>
  );

  return (
    <MobileSearchContext.Provider
      value={{
        open: searchOpen,
        setOpen: setSearchOpen,
        input: searchInput,
        trigger: searchTrigger,
        openSearch,
        closeSearch,
      }}
    >
      <DialogPrimitive.Root
        open={isMobileOpen}
        onOpenChange={(open) => {
          if (open) restoreFocus.current = true;
          setIsMobileOpen(open);
        }}
      >
        <nav
          data-mobile-search-open={searchOpen ? "" : undefined}
          className={
            searchOpen
              ? "relative z-50 flex h-10.5 w-full items-center border-b border-border bg-card px-2 text-card-foreground"
              : landing
                ? "relative z-50 mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 text-foreground sm:px-8 md:h-16"
                : "relative z-50 flex h-10.5 w-full items-center justify-between border-b border-border bg-card px-4 text-card-foreground md:h-12 md:px-8"
          }
        >
          {!searchOpen && <Logo />}
          <div
            className={
              searchOpen
                ? "w-full"
                : "ml-auto flex min-w-0 items-center gap-2 md:absolute md:left-1/2 md:w-[24%] md:-translate-x-1/2 lg:w-[32%]"
            }
          >
            {!landing && search}
          </div>
          <div
            className={
              searchOpen ? "hidden" : "hidden items-center gap-3 md:flex"
            }
          >
            <div className="flex items-center gap-1">
              <TopNavEntry href="/browse">Browse</TopNavEntry>
              {dashboard}
            </div>
            <div aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
            {githubLink}
            <div aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
            <ThemeMenu />
            {account}
          </div>
          {!searchOpen && (
            <DialogPrimitive.Trigger asChild>
              <button
                ref={trigger}
                type="button"
                aria-label="Open navigation"
                aria-expanded={isMobileOpen}
                aria-controls="mobile-navigation"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none md:hidden"
              >
                <Icon
                  icon={menu2Icon}
                  width={24}
                  height={24}
                  aria-hidden="true"
                  className={`transition-transform duration-150 motion-reduce:transition-none ${isMobileOpen ? "rotate-90" : ""}`}
                />
              </button>
            </DialogPrimitive.Trigger>
          )}
        </nav>
        <AnimatePresence key={generation}>
          {isMobileOpen && (
            <DialogPrimitive.Portal forceMount>
              <DialogPrimitive.Content
                forceMount
                ref={mobileMenu}
                aria-describedby={undefined}
                onEscapeKeyDown={(event) => {
                  // Clerk's portalled popover handles Escape outside Radix's layer stack.
                  if (
                    document.querySelector(
                      ".cl-userButtonPopoverCard, .cl-modalContent",
                    )
                  )
                    event.preventDefault();
                }}
                className="fixed inset-0 z-50 md:hidden"
                onPointerDownOutside={(event) => {
                  if (
                    event.target instanceof Element &&
                    event.target.closest(
                      ".cl-userButtonPopoverCard, .cl-modalBackdrop",
                    )
                  )
                    event.preventDefault();
                }}
                onOpenAutoFocus={(event) => {
                  event.preventDefault();
                  mobileMenu.current
                    ?.querySelector<HTMLAnchorElement>('a[href="/browse"]')
                    ?.focus();
                }}
                onCloseAutoFocus={(event) => {
                  event.preventDefault();

                  if (window.matchMedia("(min-width: 48rem)").matches) {
                    if (document.activeElement === document.body) {
                      trigger.current
                        ?.closest("nav")
                        ?.querySelector<HTMLAnchorElement>('a[href="/"]')
                        ?.focus();
                    }
                  } else if (restoreFocus.current) {
                    trigger.current?.focus();
                  }
                }}
              >
                <DialogPrimitive.Title className="sr-only">
                  Mobile navigation
                </DialogPrimitive.Title>
                <nav
                  aria-label="Mobile"
                  className={
                    landing
                      ? "relative z-50 flex h-14 w-full items-center justify-between bg-background px-4 text-foreground sm:px-8"
                      : "relative z-50 flex h-10.5 w-full items-center justify-between border-b border-border bg-card px-4 text-card-foreground"
                  }
                >
                  <Logo />
                  <div className="ml-auto flex min-w-0 items-center gap-2">
                    {!landing && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Open search"
                        className="size-11 pointer-coarse:size-11 [&_svg]:size-5"
                        onClick={openSearch}
                      >
                        <Icon icon={searchIcon} width={20} aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                  <DialogPrimitive.Close asChild>
                    <button
                      type="button"
                      aria-label="Close navigation"
                      aria-expanded="true"
                      aria-controls="mobile-navigation"
                      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
                    >
                      <motion.span
                        aria-hidden="true"
                        initial={{ rotate: 0 }}
                        animate={{ rotate: 90 }}
                        exit={{ rotate: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.15 }}
                      >
                        <Icon icon={menu2Icon} width={24} height={24} />
                      </motion.span>
                    </button>
                  </DialogPrimitive.Close>
                </nav>
                <motion.div
                  id="mobile-navigation"
                  className={`fixed inset-x-0 bottom-0 overflow-y-auto overscroll-contain bg-background px-8 py-6 md:hidden ${landing ? "top-14" : "top-10.5"}`}
                  initial={reduceMotion ? false : { opacity: 0, y: -2 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reduceMotion ? 0 : -2 }}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : {
                          type: "spring",
                          stiffness: 500,
                          damping: 28,
                          mass: 0.6,
                          opacity: { duration: 0.12 },
                        }
                  }
                >
                  <div className="mx-auto max-w-sm">
                    <MobileNavEntry href="/browse">Browse</MobileNavEntry>
                    {mobileDashboard}

                    <MobileNavDropdown label="Links">
                      <a
                        href="https://github.com/nikokomninos/devplaygrounds"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-11 w-full items-center text-sm transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
                      >
                        GitHub
                      </a>
                    </MobileNavDropdown>
                    <MobileNavDropdown label="Theme">
                      {["Light", "Dark", "System"].map((label) => (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={theme === label.toLowerCase()}
                          onClick={() => {
                            setTheme(label.toLowerCase());
                            setIsMobileOpen(false);
                          }}
                          className="flex min-h-11 w-full cursor-pointer items-center text-left text-sm transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
                        >
                          {label}
                        </button>
                      ))}
                    </MobileNavDropdown>
                    {mobileAccount}
                  </div>
                </motion.div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          )}
        </AnimatePresence>
      </DialogPrimitive.Root>
    </MobileSearchContext.Provider>
  );
}
