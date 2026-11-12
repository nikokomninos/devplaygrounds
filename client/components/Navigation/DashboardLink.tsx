"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useNavigationAuth } from "@/lib/use-navigation-auth";

import MobileNavEntry from "./MobileNavEntry";
import TopNavEntry from "./TopNavEntry";

interface DashboardLinkProps {
  mobile?: boolean;
  initialSignedIn: boolean | null;
}

export default function DashboardLink({
  mobile = false,
  initialSignedIn,
}: DashboardLinkProps) {
  const { signedIn } = useNavigationAuth(initialSignedIn);
  const reduceMotion = useReducedMotion();
  const Entry = mobile ? MobileNavEntry : TopNavEntry;

  return (
    <div
      className={
        mobile
          ? "h-[65px]"
          : "flex min-h-7 w-auto shrink-0 items-center pointer-coarse:min-h-11"
      }
    >
      <AnimatePresence initial={false}>
        {signedIn && (
          <motion.div
            key="dashboard"
            className={mobile ? "w-full" : undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.1 }}
          >
            <Entry href="/dashboard">Dashboard</Entry>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
