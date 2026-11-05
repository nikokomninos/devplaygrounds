import { Textarea as UITextarea } from "@/components/ui/textarea";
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
    <UITextarea {...props} style={{ width, ...style }} className={className} />
  );
}
