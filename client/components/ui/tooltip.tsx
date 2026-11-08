"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

import { cn } from "@/lib/utils";

interface TooltipContentProps extends Omit<
  React.ComponentProps<typeof TooltipPrimitive.Content>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
> {
  className?: string;
}

const FloatingContent = motion.create(TooltipPrimitive.Content);

const TooltipProvider = TooltipPrimitive.Provider;

const Tooltip = TooltipPrimitive.Root;

const TooltipTrigger = TooltipPrimitive.Trigger;

function TooltipContent({
  className,
  sideOffset = 4,
  ...props
}: TooltipContentProps) {
  return (
    <TooltipPrimitive.Portal>
      <FloatingContent
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: useReducedMotion() ? 0 : 0.1 }}
        sideOffset={sideOffset}
        className={cn(
          "z-50 origin-[--radix-tooltip-content-transform-origin] overflow-hidden rounded-md bg-primary px-2 py-1.5 text-xs text-primary-foreground",
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
