"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  Children,
  isValidElement,
  type ComponentProps,
} from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Icon } from "@iconify/react/offline";
import chevronDownIcon from "@iconify-icons/tabler/chevron-down";
import { cn } from "@/lib/utils";

interface SelectProps extends Omit<
  ComponentProps<typeof SelectPrimitive.Trigger>,
  "children" | "value" | "onChange"
> {
  children: React.ReactNode;
  value: string | number;
  name?: string;
  placeholder?: string;
  onValueChange: (value: string) => void;
  onOpenChange?: (open: boolean) => void;
}

const FloatingContent = motion.create(SelectPrimitive.Content);

/** Shared single-select presentation with explicit commitment and nested-overlay focus. */
export function Select({
  children,
  value,
  name,
  placeholder,
  disabled,
  onValueChange,
  onOpenChange,
  className,
  ...props
}: SelectProps) {
  const options = Children.toArray(children).filter(
    isValidElement<SelectItemProps>,
  );
  const selected = options.find(
    (option) => option.props.value === String(value),
  );
  const [open, setOpen] = useState(false);
  const [generation, setGeneration] = useState(0);
  const outside = useRef(false);
  const reduce = useReducedMotion();

  useLayoutEffect(
    () => () => {
      setOpen(false);
      setGeneration((next) => next + 1);
    },
    [],
  );

  return (
    <SelectPrimitive.Root
      name={name}
      value={String(value)}
      disabled={disabled}
      onValueChange={onValueChange}
      open={open}
      onOpenChange={(next) => {
        if (next) outside.current = false;
        setOpen(next);
        onOpenChange?.(next);
      }}
    >
      <SelectPrimitive.Trigger
        {...props}
        className={cn(
          "relative flex h-6 w-fit min-w-0 cursor-pointer items-center rounded-md border border-input bg-background py-0.5 pr-7 pl-2 text-left text-xs text-foreground transition-shadow duration-150 outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none pointer-coarse:h-8",
          className,
        )}
      >
        <span className="grid min-w-0">
          {options.map((option) => (
            <span
              key={option.props.value}
              aria-hidden="true"
              className="invisible col-start-1 row-start-1 whitespace-nowrap"
            >
              {option.props.children}
            </span>
          ))}
          <span className="col-start-1 row-start-1 truncate">
            <SelectPrimitive.Value
              data-slot="select-value"
              placeholder={placeholder}
            >
              {selected?.props.children}
            </SelectPrimitive.Value>
          </span>
        </span>
        <SelectPrimitive.Icon asChild>
          <Icon
            icon={chevronDownIcon}
            className="absolute top-1/2 right-2 size-3 -translate-y-1/2"
          />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal forceMount>
        <AnimatePresence key={generation}>
          {open && (
            <FloatingContent
              forceMount
              position="popper"
              align="start"
              sideOffset={4}
              onEscapeKeyDown={(event) => event.stopPropagation()}
              onPointerDownOutside={() => {
                outside.current = true;
              }}
              onCloseAutoFocus={(event) => {
                if (outside.current) event.preventDefault();
              }}
              initial={reduce ? false : { opacity: 0, scale: 0.98, y: -2 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                reduce ? { opacity: 1 } : { opacity: 0, scale: 0.98, y: -2 }
              }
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
              className="z-50 max-h-[var(--radix-select-content-available-height)] max-w-[var(--radix-select-content-available-width)] min-w-[max(8rem,var(--radix-select-trigger-width))] origin-[--radix-select-content-transform-origin] overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md"
            >
              <SelectPrimitive.Viewport>{children}</SelectPrimitive.Viewport>
            </FloatingContent>
          )}
        </AnimatePresence>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

interface SelectItemProps extends ComponentProps<typeof SelectPrimitive.Item> {
  className?: string;
}

export function SelectItem({ className, children, ...props }: SelectItemProps) {
  return (
    <SelectPrimitive.Item
      {...props}
      className={cn(
        "relative flex min-h-7 cursor-pointer items-center rounded-sm px-2 py-1.5 text-xs font-medium transition-opacity duration-150 outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:opacity-85 data-[state=checked]:bg-accent data-[state=checked]:text-accent-foreground motion-reduce:transition-none pointer-coarse:min-h-8",
        className,
      )}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}
