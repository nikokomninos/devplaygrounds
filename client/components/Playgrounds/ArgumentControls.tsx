"use client";

/** Edits literal arguments without discarding pending input when the dialog closes. */
import type { ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ArgumentControlsProps {
  values: string[];
  entry: string;
  bytes: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEntryChange: (value: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
  invalid?: boolean;
  error?: ReactNode;
}

export default function ArgumentControls({
  values,
  entry,
  bytes,
  open,
  onOpenChange,
  onEntryChange,
  onAdd,
  onRemove,
  invalid,
  error,
}: ArgumentControlsProps) {
  const count = values.length + (entry !== "" ? 1 : 0);

  return (
    <div className="ml-auto flex min-h-8 min-w-0 items-center justify-end gap-2">
      {!open && invalid && (
        <span className="text-xs text-destructive" role="status">
          Check arguments
        </span>
      )}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogPrimitive.Trigger asChild>
          <Button
            variant="ghost"
            aria-label="Arguments"
            aria-description={`${count} arguments`}
          >
            Arguments ({count})
          </Button>
        </DialogPrimitive.Trigger>
        <AnimatePresence>
          {open && (
            <DialogContent
              forceMount
              closeLabel="Close arguments"
              className="flex max-h-[85dvh] max-w-lg flex-col overflow-hidden"
            >
              <DialogTitle>Arguments</DialogTitle>
              <ol
                aria-label="Arguments"
                className="flex min-h-0 flex-1 flex-wrap content-start items-start gap-2 overflow-y-auto"
              >
                {values.map((value, index) => (
                  <li
                    key={index}
                    className="flex max-w-full items-center gap-2 rounded-full bg-secondary px-2 text-xs text-secondary-foreground"
                  >
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-muted-foreground tabular-nums"
                    >
                      {index + 1}
                    </span>
                    <span className="min-w-0 font-mono [overflow-wrap:anywhere] whitespace-pre-wrap">
                      {value || "(empty)"}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove argument ${index + 1}: ${value || "(empty)"}`}
                      className="inline-flex h-6 w-4 shrink-0 cursor-pointer items-center justify-center p-0 transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-8 pointer-coarse:min-w-8"
                      onClick={() => onRemove(index)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ol>
              <div className="shrink-0 space-y-3">
                <div className="flex gap-2">
                  <Input
                    aria-label="Add argument"
                    aria-invalid={invalid}
                    className="min-w-0 flex-1 font-mono"
                    value={entry}
                    onChange={(event) => onEntryChange(event.target.value)}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault();
                        onAdd();
                      }
                    }}
                  />
                  <Button
                    variant="constructive"
                    aria-label="Add argument"
                    onClick={onAdd}
                  >
                    Add
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {bytes.toLocaleString()} / 4,096 bytes · up to 64 arguments
                </p>

                {error}
                <div className="flex justify-end">
                  <DialogPrimitive.Close asChild>
                    <Button>Done</Button>
                  </DialogPrimitive.Close>
                </div>
              </div>
            </DialogContent>
          )}
        </AnimatePresence>
      </Dialog>
    </div>
  );
}
