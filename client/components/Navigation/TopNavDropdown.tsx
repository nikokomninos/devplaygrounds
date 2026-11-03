"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { Icon } from "@iconify/react/offline";
import chevronDownIcon from "@iconify-icons/tabler/chevron-down";
import DropdownMenu from "../Common/DropdownMenu";

interface TopNavDropdownProps {
  label: string;
  children: ReactNode;
}

/**
 * Displays a navigation dropdown that opens when hovered over.
 */
export default function TopNavDropdown({
  label,
  children,
}: TopNavDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <div className="flex h-9 w-fit cursor-pointer items-center gap-1 px-2 text-sm transition-opacity duration-75 hover:opacity-85 motion-reduce:transition-none">
        {label}
        <Icon
          icon={chevronDownIcon}
          width={11}
          height={11}
          aria-hidden="true"
          className={`transition-transform duration-150 motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
        />
      </div>
      <AnimatePresence>
        {isOpen && (
          <div className="absolute top-full right-0 z-50 pt-2">
            <DropdownMenu>{children}</DropdownMenu>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
