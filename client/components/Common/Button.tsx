import {
  Button as UIButton,
  type ButtonProps as UIButtonProps,
} from "@/components/ui/button";
interface ButtonProps extends Omit<UIButtonProps, "variant"> {
  variant?: "neutral" | "constructive" | "destructive" | "ghost";
}
export default function Button({ variant = "neutral", ...props }: ButtonProps) {
  return (
    <UIButton
      variant={variant === "neutral" ? "default" : variant}
      {...props}
    />
  );
}
