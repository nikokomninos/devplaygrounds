"use client";

import { motion, useReducedMotion } from "motion/react";

/**
 * Displays the given children in an animated dropdown menu.
 * Must be wrapped in AnimatePresence for the exit animation to play
 */
export default function DropdownMenu({
  children,
}: {
  children: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className="h-fit w-30 origin-top rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-sm"
      initial={reduceMotion ? false : { opacity: 0, scale: 0.98, y: -2 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.98, y: -2 }}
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
      {children}
    </motion.div>
  );
}
