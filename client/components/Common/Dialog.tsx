"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  Dialog as Root,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";

interface DialogProps {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
  className?: string;
}

export default function Dialog({
  title,
  children,
  onDismiss,
  className,
}: DialogProps) {
  const previous = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    previous.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  }, []);

  return (
    <Root
      open
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <DialogContent
        className={className}
        closeLabel={`Close ${title}`}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          const target = (
            event.currentTarget as HTMLElement
          ).querySelector<HTMLElement>("[data-initial-focus]");

          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();

          if (previous.current?.isConnected) previous.current.focus();
        }}
      >
        <DialogTitle className="mb-4 pr-8 text-base font-medium">
          {title}
        </DialogTitle>
        {children}
      </DialogContent>
    </Root>
  );
}
