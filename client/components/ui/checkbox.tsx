"use client";

import type { ComponentProps } from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Icon } from "@iconify/react/offline";
import checkIcon from "@iconify-icons/tabler/check";
import { cn } from "@/lib/utils";

interface CheckboxProps extends ComponentProps<typeof CheckboxPrimitive.Root> {
  className?: string;
}

/** Compact Radix checkbox with the shared control colors and keyboard focus. */
export function Checkbox({ className, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      {...props}
      className={cn(
        "flex size-3 shrink-0 cursor-pointer items-center justify-center rounded-xs border border-input bg-background text-foreground transition-[opacity,box-shadow] duration-150 hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground motion-reduce:transition-none",
        className,
      )}
    >
      <CheckboxPrimitive.Indicator>
        <Icon icon={checkIcon} width={10} height={10} aria-hidden="true" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
