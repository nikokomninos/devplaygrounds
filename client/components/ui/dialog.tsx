"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";

import * as DialogPrimitive from "@radix-ui/react-dialog";

import { Icon } from "@iconify/react/offline";
import xIcon from "@iconify-icons/tabler/x";

import { cn } from "@/lib/utils";

interface DialogTitleProps extends React.ComponentProps<
  typeof DialogPrimitive.Title
> {
  className?: string;
}

interface DialogOverlayProps extends Omit<
  React.ComponentProps<typeof DialogPrimitive.Overlay>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
> {
  className?: string;
}

interface DialogContentProps extends Omit<
  React.ComponentProps<typeof DialogPrimitive.Content>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
> {
  className?: string;
  closeLabel?: string;
}

const Surface = motion.create(DialogPrimitive.Content);
const Backdrop = motion.create(DialogPrimitive.Overlay);
const Dialog = DialogPrimitive.Root;

const DialogPortal = DialogPrimitive.Portal;

function DialogOverlay({ className, ...props }: DialogOverlayProps) {
  return (
    <Backdrop
      // Keep Motion on its JS path: native modal animations restart in Firefox.
      onUpdate={() => undefined}
      initial={{ opacity: 0 }}
      animate={{
        opacity: 1,
        transition: { duration: useReducedMotion() ? 0 : 0.18 },
      }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      className={cn("fixed inset-0 z-50 bg-background/75", className)}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  closeLabel = "Close",
  forceMount,
  ...props
}: DialogContentProps) {
  const reduce = useReducedMotion();

  return (
    <DialogPortal forceMount={forceMount}>
      <DialogOverlay />
      <Surface
        // Keep Motion on its JS path: native modal animations restart in Firefox.
        onUpdate={() => undefined}
        initial={{ opacity: 0, scale: reduce ? 1 : 0.98 }}
        animate={{
          opacity: 1,
          scale: 1,
          transition: { duration: reduce ? 0 : 0.18, ease: "easeOut" },
        }}
        exit={{
          opacity: 0,
          scale: reduce ? 1 : 0.98,
          transition: { duration: reduce ? 0 : 0.12, ease: "easeIn" },
        }}
        className={cn(
          "fixed top-[50%] left-[50%] z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto rounded-md border border-border bg-popover p-6 text-popover-foreground shadow-lg outline-0",
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label={closeLabel}
          className="absolute top-3 right-3 flex size-7 cursor-pointer! items-center justify-center rounded-sm bg-transparent opacity-70 ring-offset-background transition-[opacity,box-shadow] duration-150 hover:opacity-85 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-none disabled:pointer-events-none motion-reduce:transition-none pointer-coarse:size-8"
        >
          <Icon
            icon={xIcon}
            aria-hidden="true"
            className="pointer-events-none h-4 w-4"
          />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      </Surface>
    </DialogPortal>
  );
}

function DialogTitle({ className, ...props }: DialogTitleProps) {
  return (
    <DialogPrimitive.Title
      className={cn(
        "text-lg leading-none font-semibold tracking-tight",
        className,
      )}
      {...props}
    />
  );
}

export { Dialog, DialogPortal, DialogOverlay, DialogContent, DialogTitle };
