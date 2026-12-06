"use client";

/** Edits literal arguments without discarding pending input when the dialog closes. */
import { useId, type ReactNode } from "react";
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
  const descriptionId = useId();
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
              aria-describedby={descriptionId}
              closeLabel="Close arguments"
              className="flex max-h-[85dvh] max-w-lg flex-col overflow-hidden"
            >
              <DialogTitle>Arguments</DialogTitle>
              <p id={descriptionId} className="text-sm text-muted-foreground">
                Add one argument at a time. Order and duplicates are preserved.
              </p>
              <ol
                aria-label="Arguments"
                className="min-h-0 flex-1 space-y-2 overflow-y-auto"
              >
                {values.map((value, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-3 rounded-md bg-secondary p-3 text-sm text-secondary-foreground"
                  >
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-muted-foreground tabular-nums"
                    >
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 font-mono [overflow-wrap:anywhere] whitespace-pre-wrap">
                      {value || "(empty)"}
                    </span>
                    <Button
                      variant="destructive"
                      aria-label={`Remove argument ${index + 1}: ${value || "(empty)"}`}
                      onClick={() => onRemove(index)}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ol>
              <div className="shrink-0 space-y-3">
                <div className="flex gap-2">
                  <Input
                    aria-label="Add argument"
                    aria-describedby={descriptionId}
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
