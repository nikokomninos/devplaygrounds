"use client";

import * as React from "react";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";

import { cn } from "@/lib/utils";

interface DropdownMenuSeparatorProps extends React.ComponentProps<
  typeof DropdownMenuPrimitive.Separator
> {
  className?: string;
}

interface DropdownMenuItemProps extends React.ComponentProps<
  typeof DropdownMenuPrimitive.Item
> {
  className?: string;
}

interface DropdownMenuContentProps extends Omit<
  React.ComponentProps<typeof DropdownMenuPrimitive.Content>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
> {
  className?: string;
}

const FloatingContent = motion.create(DropdownMenuPrimitive.Content);

const OpenContext = React.createContext({ open: false, generation: 0 });

interface DropdownMenuProps extends React.ComponentProps<
  typeof DropdownMenuPrimitive.Root
> {
  open?: boolean;
}

function DropdownMenu({
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  ...props
}: DropdownMenuProps) {
  const [internal, setInternal] = React.useState(defaultOpen);
  const [generation, setGeneration] = React.useState(0);
  React.useLayoutEffect(
    () => () => {
      setInternal(false);
      // Activity stops animations while hidden; discard any unfinished exit on return.
      setGeneration((value) => value + 1);
    },
    [],
  );

  const open = controlled ?? internal;

  return (
    <OpenContext.Provider value={{ open, generation }}>
      <DropdownMenuPrimitive.Root
        {...props}
        open={open}
        onOpenChange={(next) => {
          setInternal(next);
          onOpenChange?.(next);
        }}
      />
    </OpenContext.Provider>
  );
}

const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

function DropdownMenuContent({
  className,
  sideOffset = 4,
  ...props
}: DropdownMenuContentProps) {
  const { open, generation } = React.useContext(OpenContext);
  const reduce = useReducedMotion();

  return (
    <DropdownMenuPrimitive.Portal forceMount>
      <AnimatePresence key={generation}>
        {open && (
          <FloatingContent
            forceMount
            initial={reduce ? false : { opacity: 0, scale: 0.98, y: -2 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 1 } : { opacity: 0, scale: 0.98, y: -2 }}
            transition={
              reduce
                ? { duration: 0 }
                : {
                    type: "spring",
                    stiffness: 500,
                    damping: 28,
                    mass: 0.6,
                    opacity: { duration: 0.12 },
                  }
            }
            sideOffset={sideOffset}
            className={cn(
              "z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-[8rem] origin-[--radix-dropdown-menu-content-transform-origin] overflow-x-hidden overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md",
              className,
            )}
            {...props}
          />
        )}
      </AnimatePresence>
    </DropdownMenuPrimitive.Portal>
  );
}

function DropdownMenuItem({ className, ...props }: DropdownMenuItemProps) {
  return (
    <DropdownMenuPrimitive.Item
      className={cn(
        "relative flex min-h-7 cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-xs font-medium transition-opacity duration-150 outline-none select-none hover:opacity-85 focus:opacity-85 data-[disabled]:pointer-events-none data-[disabled]:opacity-50 motion-reduce:transition-none pointer-coarse:min-h-11 [&>svg]:size-4 [&>svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: DropdownMenuSeparatorProps) {
  return (
    <DropdownMenuPrimitive.Separator
      className={cn("-mx-1 my-1 h-px bg-muted", className)}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
};
