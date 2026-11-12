"use client";
import { useRef, useState, useEffect, type ReactNode } from "react";
import { Icon } from "@iconify/react/offline";
import chevronDownIcon from "@iconify-icons/tabler/chevron-down";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
} from "@/components/ui/dropdown-menu";

interface TopNavDropdownProps {
  label: string;
  children: ReactNode;
}

export default function TopNavDropdown({
  label,
  children,
}: TopNavDropdownProps) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function enter() {
    clearTimeout(timer.current);
    setOpen(true);
  }

  function leave() {
    timer.current = setTimeout(() => setOpen(false), 120);
  }

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="group"
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") enter();
          }}
          onPointerLeave={leave}
        >
          {label}
          <Icon
            icon={chevronDownIcon}
            width={11}
            height={11}
            className="size-2.5! transition-transform duration-150 group-data-[state=open]:rotate-180 motion-reduce:transition-none"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onPointerEnter={enter}
        onPointerLeave={leave}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
