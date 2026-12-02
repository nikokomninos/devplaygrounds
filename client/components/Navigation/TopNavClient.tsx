"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useTheme } from "next-themes";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { Icon } from "@iconify/react/offline";
import menu2Icon from "@iconify-icons/tabler/menu-2";
import Logo from "./Logo";
import ThemeMenu from "./ThemeMenu";
import TopNavDropdown from "./TopNavDropdown";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import MobileNavDropdown from "./MobileNavDropdown";
import TopNavEntry from "./TopNavEntry";
import MobileNavEntry from "./MobileNavEntry";

const navigation = [
  { label: "About", links: [{ label: "FAQ", href: "/faq" }] },
];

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
  const pathname = usePathname();
  const [generation, setGeneration] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(true);
  const mobileMenu = useRef<HTMLDivElement>(null);
  const { theme, setTheme } = useTheme();
  const reduceMotion = useReducedMotion();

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

  return (
    <DialogPrimitive.Root
      open={isMobileOpen}
      onOpenChange={(open) => {
        if (open) restoreFocus.current = true;
        setIsMobileOpen(open);
      }}
    >
      <nav className="relative z-50 flex h-10.5 w-full items-center justify-between border-b border-border bg-card px-4 text-card-foreground md:h-12 md:px-8">
        <Logo />
        <div className="ml-auto flex min-w-0 items-center gap-2 md:absolute md:left-1/2 md:w-[24%] md:-translate-x-1/2 lg:w-[32%]">
          {search}
        </div>
        <div className="hidden items-center gap-3 md:flex">
          <div className="flex items-center gap-1">
            <TopNavEntry href="/browse">Browse</TopNavEntry>
            {dashboard}
            {navigation.map(({ label, links }) => (
              <TopNavDropdown key={label} label={label}>
                {links.map((link) => (
                  <DropdownMenuItem key={link.href} asChild>
                    <Link href={link.href}>{link.label}</Link>
                  </DropdownMenuItem>
                ))}
              </TopNavDropdown>
            ))}
          </div>
          <div aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
          <ThemeMenu />
          {account}
        </div>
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
                className="relative z-50 flex h-10.5 w-full items-center justify-between border-b border-border bg-card px-4 text-card-foreground"
              >
                <Logo />
                <div className="ml-auto flex min-w-0 items-center gap-2">
                  {search}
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
                className="fixed inset-x-0 top-10.5 bottom-0 overflow-y-auto overscroll-contain bg-background px-8 py-6 md:hidden"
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
                  {navigation.map(({ label, links }) => (
                    <MobileNavDropdown key={label} label={label}>
                      {links.map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          className="flex min-h-11 items-center text-sm transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
                        >
                          {link.label}
                        </Link>
                      ))}
                    </MobileNavDropdown>
                  ))}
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
  );
}
