import { Input as UIInput } from "@/components/ui/input";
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
    <UIInput {...props} style={{ width, ...style }} className={className} />
  );
}
