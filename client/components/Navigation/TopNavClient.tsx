"use client";

import { useState, type ReactNode } from "react";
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

export default function TopNavClient({
  search,
  dashboard,
  account,
  mobileDashboard,
  mobileAccount,
}: TopNavClientProps) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const { theme, setTheme } = useTheme();
  const reduceMotion = useReducedMotion();

  return (
    <nav
      className="relative z-50 flex h-10.5 w-full items-center justify-between border-b border-border bg-card px-4 text-card-foreground md:h-12 md:px-8"
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a")) {
          setIsMobileOpen(false);
        }
      }}
    >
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
      <button
        type="button"
        aria-label={isMobileOpen ? "Close navigation" : "Open navigation"}
        aria-expanded={isMobileOpen}
        aria-controls="mobile-navigation"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none md:hidden"
        onClick={() => setIsMobileOpen((open) => !open)}
      >
        <Icon
          icon={menu2Icon}
          width={24}
          height={24}
          aria-hidden="true"
          className={`transition-transform duration-150 motion-reduce:transition-none ${isMobileOpen ? "rotate-90" : ""}`}
        />
      </button>
      <AnimatePresence>
        {isMobileOpen && (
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
              <Link
                href="/browse"
                className="flex min-h-11 items-center text-sm transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
              >
                Browse
              </Link>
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
        )}
      </AnimatePresence>
    </nav>
  );
}
