import type { ComponentProps, CSSProperties } from "react";

interface TextareaProps extends ComponentProps<"textarea"> {
  width?: CSSProperties["width"];
}

export default function Textarea({
  width,
  style,
  className = "",
  ...props
}: TextareaProps) {
  return (
    <textarea
      {...props}
      style={{ width, ...style }}
      className={`resize-y rounded-md border border-input bg-background px-3 py-3 text-foreground ring-2 ring-transparent ring-offset-2 ring-offset-background outline-hidden transition-shadow duration-150 focus:ring-ring motion-reduce:transition-none ${className}`}
    />
  );
}
