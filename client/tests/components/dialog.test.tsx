import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { useState } from "react";
import { AnimatePresence } from "motion/react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

function AnimatedDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger>Open example</DialogPrimitive.Trigger>
      <AnimatePresence>
        {open && (
          <DialogContent forceMount aria-describedby={undefined}>
            <DialogTitle>Example</DialogTitle>
            <DialogPrimitive.Close>Done</DialogPrimitive.Close>
          </DialogContent>
        )}
      </AnimatePresence>
    </Dialog>
  );
}

test("force-mounted dialogs remain mounted for their close animation", async () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  render(<AnimatedDialog />);
  const trigger = screen.getByRole("button", { name: "Open example" });
  await userEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Example" });
  await userEvent.click(screen.getByRole("button", { name: "Done" }));

  expect(dialog).toBeInTheDocument();
  expect(dialog).toHaveAttribute("data-state", "closed");
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(trigger).toHaveFocus();
  vi.unstubAllGlobals();
});
