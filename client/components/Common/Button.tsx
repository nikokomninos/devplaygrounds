import type { ComponentProps } from "react";

interface ButtonProps extends ComponentProps<"button"> {
  variant?: "neutral" | "constructive" | "destructive";
}

const variants = {
  neutral: "bg-primary text-primary-foreground",
  constructive: "bg-constructive text-constructive-foreground",
  destructive: "bg-destructive text-destructive-foreground",
};

export default function Button({
  variant = "neutral",
  type = "button",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium outline-hidden transition-opacity duration-150 focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4 focus-visible:opacity-85 enabled:cursor-pointer enabled:hover:opacity-85 disabled:cursor-not-allowed motion-reduce:transition-none ${variants[variant]} ${className}`}
    />
  );
}
