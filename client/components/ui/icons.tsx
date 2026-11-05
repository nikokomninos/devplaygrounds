import { Icon } from "@iconify/react/offline";
import x from "@iconify-icons/tabler/x";
import type { ComponentProps } from "react";
interface UIIconProps extends Omit<ComponentProps<typeof Icon>, "icon"> {
  className?: string;
}
export function X(props: UIIconProps) {
  return <Icon {...props} icon={x} aria-hidden="true" />;
}
