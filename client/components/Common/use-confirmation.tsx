"use client";
import type { ButtonProps } from "@/components/ui/button";
import { AnimatePresence } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";

interface ConfirmationOptions {
  title?: string;
  actionLabel?: string | null;
  cancelLabel?: string;
  returnFocus?: HTMLElement | null;
  actionVariant?: ButtonProps["variant"];
  cancelVariant?: ButtonProps["variant"];
}

interface ConfirmationRequest extends ConfirmationOptions {
  message: string;
}

export function useConfirmation() {
  const [dialog, setDialog] = useState<ConfirmationRequest | null>(null);
  const [generation, setGeneration] = useState(0);
  const previousFocus = useRef<HTMLElement | null>(null);
  const pending = useRef<((value: boolean) => void) | null>(null);
  useLayoutEffect(() => {
    return () => {
      pending.current?.(false);
      pending.current = null;
      setDialog(null);
      // Drop exit animations suspended while React Activity hides the editor.
      setGeneration((value) => value + 1);
    };
  }, []);

  function finish(value: boolean) {
    pending.current?.(value);
    pending.current = null;
    setDialog(null);
  }

  function confirm(text: string, options: ConfirmationOptions = {}) {
    if (pending.current) return Promise.resolve(false);

    if (options.returnFocus?.isConnected)
      previousFocus.current = options.returnFocus;
    else if (
      document.activeElement instanceof HTMLElement &&
      !document.activeElement.closest('[role="alertdialog"]')
    )
      previousFocus.current = document.activeElement;

    setDialog({ message: text, ...options });

    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
    });
  }

  const confirmation = (
    <AlertDialog
      open={dialog !== null}
      onOpenChange={(open) => {
        if (!open) finish(false);
      }}
    >
      <AnimatePresence key={generation}>
        {dialog !== null && (
          <AlertDialogContent
            className={
              dialog.actionLabel === null
                ? "max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto]"
                : undefined
            }
            onCloseAutoFocus={(event) => {
              event.preventDefault();

              if (previousFocus.current?.isConnected) {
                previousFocus.current.focus({ preventScroll: true });
              }
            }}
          >
            <AlertDialogTitle>
              {dialog.title ?? "Confirm action"}
            </AlertDialogTitle>
            <AlertDialogDescription
              tabIndex={dialog.actionLabel === null ? 0 : undefined}
              className={
                dialog.actionLabel === null
                  ? "min-h-0 overflow-y-auto whitespace-pre-line text-popover-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  : undefined
              }
            >
              {dialog.message}
            </AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogCancel
                variant={dialog.cancelVariant}
                onClick={() => finish(false)}
              >
                {dialog.cancelLabel ?? "Cancel"}
              </AlertDialogCancel>
              {dialog.actionLabel !== null && (
                <AlertDialogAction
                  variant={dialog.actionVariant}
                  onClick={() => finish(true)}
                >
                  {dialog.actionLabel ?? "Continue"}
                </AlertDialogAction>
              )}
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AnimatePresence>
    </AlertDialog>
  );

  return { confirm, confirmation, confirming: dialog !== null };
}
