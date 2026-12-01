"use client";

import * as React from "react";

import { motion, useReducedMotion } from "motion/react";

import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";

import { cn } from "@/lib/utils";

import { buttonVariants, type ButtonProps } from "@/components/ui/button";

interface AlertDialogActionProps extends React.ComponentProps<
  typeof AlertDialogPrimitive.Action
> {
  className?: string;
  variant?: ButtonProps["variant"];
}

interface AlertDialogContentProps extends Omit<
  React.ComponentProps<typeof AlertDialogPrimitive.Content>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
> {
  className?: string;
}

interface AlertDialogTitleProps extends React.ComponentProps<
  typeof AlertDialogPrimitive.Title
> {
  className?: string;
}

interface AlertDialogDescriptionProps extends React.ComponentProps<
  typeof AlertDialogPrimitive.Description
> {
  className?: string;
}

interface AlertDialogOverlayProps extends Omit<
  React.ComponentProps<typeof AlertDialogPrimitive.Overlay>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
> {
  className?: string;
}

interface AlertDialogCancelProps extends React.ComponentProps<
  typeof AlertDialogPrimitive.Cancel
> {
  className?: string;
  variant?: ButtonProps["variant"];
}

interface AlertDialogFooterProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
}

const FloatingContent = motion.create(AlertDialogPrimitive.Content);

const Backdrop = motion.create(AlertDialogPrimitive.Overlay);
const AlertDialog = AlertDialogPrimitive.Root;
const AlertDialogTrigger = AlertDialogPrimitive.Trigger;

const AlertDialogPortal = AlertDialogPrimitive.Portal;

function AlertDialogOverlay({ className, ...props }: AlertDialogOverlayProps) {
  return (
    <Backdrop
      // Keep Motion on its JS path: native modal animations restart in Firefox.
      onUpdate={() => undefined}
      forceMount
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

function AlertDialogContent({ className, ...props }: AlertDialogContentProps) {
  const reduce = useReducedMotion();

  return (
    <AlertDialogPortal forceMount>
      <AlertDialogOverlay />
      <FloatingContent
        // Keep Motion on its JS path: native modal animations restart in Firefox.
        onUpdate={() => undefined}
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
        className={cn(
          "fixed top-[50%] left-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border border-border bg-popover p-6 text-popover-foreground shadow-lg sm:rounded-md",
          className,
        )}
        {...props}
      />
    </AlertDialogPortal>
  );
}

const AlertDialogFooter = ({ className, ...props }: AlertDialogFooterProps) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2",
      className,
    )}
    {...props}
  />
);

function AlertDialogTitle({ className, ...props }: AlertDialogTitleProps) {
  return (
    <AlertDialogPrimitive.Title
      className={cn("text-lg font-semibold", className)}
      {...props}
    />
  );
}

function AlertDialogDescription({
  className,
  ...props
}: AlertDialogDescriptionProps) {
  return (
    <AlertDialogPrimitive.Description
      className={cn("text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

function AlertDialogAction({
  className,
  variant,
  ...props
}: AlertDialogActionProps) {
  return (
    <AlertDialogPrimitive.Action
      className={cn(buttonVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertDialogCancel({
  className,
  variant = "outline",
  ...props
}: AlertDialogCancelProps) {
  return (
    <AlertDialogPrimitive.Cancel
      className={cn(buttonVariants({ variant }), "mt-2 sm:mt-0", className)}
      {...props}
    />
  );
}

export {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
};
