import type { ComponentProps } from "react";
import Link from "next/link";
import { buttonVariants, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface LinkButtonProps extends ComponentProps<typeof Link> {
  variant?: ButtonProps["variant"];
}

export default function LinkButton({
  className = "",
  variant = "outline",
  ...props
}: LinkButtonProps) {
  return (
    <Link {...props} className={cn(buttonVariants({ variant }), className)} />
  );
}
