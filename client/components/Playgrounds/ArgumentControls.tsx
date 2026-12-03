"use client";

/** Shares literal argument chips, limits, and transitions between author and reader editors. */
import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ArgumentControlsProps {
  values: string[];
  entry: string;
  bytes: number;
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
  onEntryChange,
  onAdd,
  onRemove,
  invalid,
  error,
}: ArgumentControlsProps) {
  const [argumentsOpen, setArgumentsOpen] = useState(false);
  const reduceMotion = useReducedMotion();

  return (
    <div className="ml-auto flex min-h-8 max-w-[70%] min-w-0 items-center justify-end">
      {!argumentsOpen && error}
      <AnimatePresence initial={false} mode="wait">
        {argumentsOpen ? (
          <motion.div
            key="expanded"
            id="command-line-arguments"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.075 }}
            className="flex min-w-0 items-center overflow-hidden"
          >
            <div className="flex min-w-0 items-center gap-2 overflow-x-auto py-1 pr-2">
              <ul
                aria-label="Arguments"
                className="flex shrink-0 items-center gap-2"
              >
                {values.map((value, index) => (
                  <li
                    key={index}
                    className="flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2 text-xs text-secondary-foreground"
                  >
                    <span className="flex min-w-0 items-baseline gap-1.5">
                      <span
                        aria-hidden="true"
                        className="shrink-0 text-[10px] text-muted-foreground tabular-nums"
                      >
                        {index + 1}
                      </span>
                      <span
                        className="max-w-32 truncate whitespace-pre"
                        title={value}
                      >
                        {value || "(empty)"}
                      </span>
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
              </ul>
              <div className="flex shrink-0 items-center gap-2">
                <Input
                  aria-label="Add argument"
                  aria-describedby="arguments-limit"
                  aria-invalid={invalid}
                  className="w-20 font-mono"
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
                <Button aria-label="Add argument" onClick={onAdd}>
                  Add
                </Button>
              </div>
              <p id="arguments-limit" className="sr-only">
                {bytes.toLocaleString()} / 4,096 bytes · up to 64 arguments
              </p>
              {error}
            </div>

            <button
              type="button"
              aria-label="Arguments"
              aria-expanded={argumentsOpen}
              aria-controls="command-line-arguments"
              title={`${bytes.toLocaleString()} / 4,096 bytes · up to 64 arguments`}
              onClick={() => setArgumentsOpen(!argumentsOpen)}
              className="flex min-h-7 shrink-0 cursor-pointer items-center gap-1 text-xs transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-8"
            >
              <span aria-hidden="true">−</span>
            </button>
          </motion.div>
        ) : (
          // Keep Motion opacity separate from the button hover fade to avoid Firefox resets.
          <motion.div
            key="collapsed"
            className="shrink-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.075 }}
          >
            <button
              type="button"
              aria-label="Arguments"
              aria-expanded={argumentsOpen}
              aria-controls="command-line-arguments"
              title={`${bytes.toLocaleString()} / 4,096 bytes · up to 64 arguments`}
              onClick={() => setArgumentsOpen(!argumentsOpen)}
              className="flex min-h-7 shrink-0 cursor-pointer items-center gap-1 text-xs transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-8"
            >
              <span>Arguments</span>
              <span aria-hidden="true">+</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
