"use client";

import { Suspense, useState } from "react";
import { useTheme } from "next-themes";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { LucideMenu } from "lucide-react";
import Logo from "./Logo";
import ThemeMenu from "./ThemeMenu";
import TopNavDropdown from "./TopNavDropdown";
import TopNavDropdownElement from "./TopNavDropdownElement";
import MobileNavDropdown from "./MobileNavDropdown";
import AuthControls from "./AuthControls";
import Spinner from "@/components/Common/Spinner";
import DashboardLink from "./DashboardLink";

const navigation = [
  { label: "About", links: [{ label: "FAQ", href: "/faq" }] },
];

/**
 * Displays the top navigation bar. Contains the site logo,
 * navigation links, theme menu, and external links.
 * Uses a collapsible navigation panel on mobile
 */
export default function TopNav() {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const { theme, setTheme } = useTheme();
  const reduceMotion = useReducedMotion();

  return (
    <nav
      className="relative z-50 flex h-16 w-full items-center justify-between border-b border-border bg-background px-6 md:h-20 md:border-b-0 md:px-20"
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a")) {
          setIsMobileOpen(false);
        }
      }}
    >
      <Logo />
      <div className="hidden items-center gap-3 md:flex">
        <Suspense fallback={<Spinner size={6} label="Loading navigation" />}>
          <DashboardLink />
        </Suspense>
        {navigation.map(({ label, links }) => (
          <TopNavDropdown key={label} label={label}>
            {links.map((link) => (
              <TopNavDropdownElement key={link.href} href={link.href}>
                {link.label}
              </TopNavDropdownElement>
            ))}
          </TopNavDropdown>
        ))}
        <div aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
        <ThemeMenu />
        <Suspense fallback={<Spinner size={6} label="Loading navigation" />}>
          <AuthControls />
        </Suspense>
      </div>
      <button
        type="button"
        aria-label={isMobileOpen ? "Close navigation" : "Open navigation"}
        aria-expanded={isMobileOpen}
        aria-controls="mobile-navigation"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none md:hidden"
        onClick={() => setIsMobileOpen((open) => !open)}
      >
        <LucideMenu
          size={24}
          aria-hidden="true"
          className={`transition-transform duration-150 motion-reduce:transition-none ${isMobileOpen ? "rotate-90" : ""}`}
        />
      </button>
      <AnimatePresence>
        {isMobileOpen && (
          <motion.div
            id="mobile-navigation"
            className="fixed inset-x-0 top-16 bottom-0 overflow-y-auto overscroll-contain bg-background px-8 py-6 md:hidden"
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
              <Suspense
                fallback={<Spinner size={6} label="Loading navigation" />}
              >
                <DashboardLink mobile />
              </Suspense>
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
              <Suspense
                fallback={<Spinner size={6} label="Loading navigation" />}
              >
                <AuthControls mobile />
              </Suspense>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
