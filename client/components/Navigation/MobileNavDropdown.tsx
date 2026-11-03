"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Icon } from "@iconify/react/offline";
import chevronDownIcon from "@iconify-icons/tabler/chevron-down";

interface MobileNavDropdownProps {
  label: string;
  children: ReactNode;
}

/**
 * Displays a mobile navigation dropdown that expands when clicked.
 * Rotates the chevron while open and animates the given children
 */
export default function MobileNavDropdown({
  label,
  children,
}: MobileNavDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const reduceMotion = useReducedMotion();

  return (
    <div className="border-b border-border">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="flex w-full cursor-pointer items-center justify-between py-5 text-left text-base transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
      >
        {label}
        <Icon
          icon={chevronDownIcon}
          width={16}
          height={16}
          aria-hidden="true"
          className={`transition-transform duration-150 motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
        />
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            className="overflow-hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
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
            <div className="pb-4 pl-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
