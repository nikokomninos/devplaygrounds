"use client";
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

export function useConfirmation() {
  const [message, setMessage] = useState<string | null>(null);
  const pending = useRef<((value: boolean) => void) | null>(null);
  useLayoutEffect(
    () => () => {
      pending.current?.(false);
      pending.current = null;
      setMessage(null);
    },
    [],
  );

  function finish(value: boolean) {
    pending.current?.(value);
    pending.current = null;
    setMessage(null);
  }

  function confirm(text: string) {
    if (pending.current) return Promise.resolve(false);

    setMessage(text);

    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
    });
  }

  const confirmation = (
    <AlertDialog
      open={message !== null}
      onOpenChange={(open) => {
        if (!open) finish(false);
      }}
    >
      <AnimatePresence>
        {message !== null && (
          <AlertDialogContent>
            <AlertDialogTitle>Confirm action</AlertDialogTitle>
            <AlertDialogDescription>{message}</AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => finish(false)}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction onClick={() => finish(true)}>
                Continue
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AnimatePresence>
    </AlertDialog>
  );

  return { confirm, confirmation };
}
