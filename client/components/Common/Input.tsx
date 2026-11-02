import type { ComponentProps, CSSProperties } from "react";

interface InputProps extends Omit<ComponentProps<"input">, "width"> {
  width?: CSSProperties["width"];
}

export default function Input({
  width,
  style,
  className = "",
  ...props
}: InputProps) {
  return (
    <input
      {...props}
      style={{ width, ...style }}
      className={`min-h-11 rounded-md border border-input bg-background px-3 text-foreground ring-2 ring-transparent ring-offset-2 ring-offset-background outline-hidden transition-shadow duration-150 focus:ring-ring motion-reduce:transition-none ${className}`}
    />
  );
}
