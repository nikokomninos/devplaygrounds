import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";

interface LinkButtonProps extends ComponentProps<typeof Link> {
  children: ReactNode;
}

export default function LinkButton({
  className = "",
  ...props
}: LinkButtonProps) {
  return (
    <Link
      {...props}
      className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-border bg-popover px-4 py-1.5 text-sm font-medium text-popover-foreground outline-hidden transition-opacity duration-150 hover:opacity-85 focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4 focus-visible:opacity-85 motion-reduce:transition-none ${className}`}
    />
  );
}
