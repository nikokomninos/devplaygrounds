"use client";

import * as React from "react";

import { motion, useReducedMotion } from "motion/react";

import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";

import { cn } from "@/lib/utils";

import { buttonVariants } from "@/components/ui/button";

interface AlertDialogPrimitiveActionProps extends React.ComponentPropsWithoutRef<
  typeof AlertDialogPrimitive.Action
> {
  className?: string;
}

interface AlertDialogPrimitiveContentProps extends Omit<
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Content>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
> {
  className?: string;
}

interface AlertDialogPrimitiveTitleProps extends React.ComponentPropsWithoutRef<
  typeof AlertDialogPrimitive.Title
> {
  className?: string;
}

interface AlertDialogPrimitiveDescriptionProps extends React.ComponentPropsWithoutRef<
  typeof AlertDialogPrimitive.Description
> {
  className?: string;
}

interface AlertDialogPrimitiveOverlayProps extends Omit<
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Overlay>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
> {
  className?: string;
}

interface AlertDialogPrimitiveCancelProps extends React.ComponentPropsWithoutRef<
  typeof AlertDialogPrimitive.Cancel
> {
  className?: string;
}

interface DivProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
}

const FloatingContent = motion.create(AlertDialogPrimitive.Content);

const Backdrop = motion.create(AlertDialogPrimitive.Overlay);
const AlertDialog = AlertDialogPrimitive.Root;

const AlertDialogPortal = AlertDialogPrimitive.Portal;

const AlertDialogOverlay = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Overlay>,
  AlertDialogPrimitiveOverlayProps
>(({ className, ...props }, ref) => (
  <Backdrop
    forceMount
    initial={{ opacity: 0 }}
    animate={{
      opacity: 1,
      transition: { duration: useReducedMotion() ? 0 : 0.18 },
    }}
    exit={{ opacity: 0, transition: { duration: 0.12 } }}
    className={cn("fixed inset-0 z-50 bg-background/75", className)}
    {...props}
    ref={ref}
  />
));

AlertDialogOverlay.displayName = AlertDialogPrimitive.Overlay.displayName;

const AlertDialogContent = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Content>,
  AlertDialogPrimitiveContentProps
>(({ className, ...props }, ref) => {
  const reduce = useReducedMotion();
  return (
    <AlertDialogPortal forceMount>
      <AlertDialogOverlay />
      <FloatingContent
        forceMount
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
        ref={ref}
        className={cn(
          "fixed top-[50%] left-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border border-border bg-popover p-6 text-popover-foreground shadow-lg duration-200 sm:rounded-md",
          className,
        )}
        {...props}
      />
    </AlertDialogPortal>
  );
});

AlertDialogContent.displayName = AlertDialogPrimitive.Content.displayName;

const AlertDialogFooter = ({ className, ...props }: DivProps) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2",
      className,
    )}
    {...props}
  />
);

AlertDialogFooter.displayName = "AlertDialogFooter";

const AlertDialogTitle = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Title>,
  AlertDialogPrimitiveTitleProps
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold", className)}
    {...props}
  />
));

AlertDialogTitle.displayName = AlertDialogPrimitive.Title.displayName;

const AlertDialogDescription = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Description>,
  AlertDialogPrimitiveDescriptionProps
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Description
    ref={ref}
    className={cn("text-xs text-muted-foreground", className)}
    {...props}
  />
));

AlertDialogDescription.displayName =
  AlertDialogPrimitive.Description.displayName;

const AlertDialogAction = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Action>,
  AlertDialogPrimitiveActionProps
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Action
    ref={ref}
    className={cn(buttonVariants(), className)}
    {...props}
  />
));

AlertDialogAction.displayName = AlertDialogPrimitive.Action.displayName;

const AlertDialogCancel = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Cancel>,
  AlertDialogPrimitiveCancelProps
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Cancel
    ref={ref}
    className={cn(
      buttonVariants({ variant: "outline" }),
      "mt-2 sm:mt-0",
      className,
    )}
    {...props}
  />
));

AlertDialogCancel.displayName = AlertDialogPrimitive.Cancel.displayName;
export {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
};
