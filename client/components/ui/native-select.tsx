import type { ComponentProps } from "react";
import { Icon } from "@iconify/react/offline";
import chevronDownIcon from "@iconify-icons/tabler/chevron-down";
import { cn } from "@/lib/utils";

interface NativeSelectProps extends ComponentProps<"select"> {
  className?: string;
}

export function NativeSelect({ className, ...props }: NativeSelectProps) {
  return (
    <div className="relative w-fit has-[select:disabled]:opacity-50">
      <select
        {...props}
        className={cn(
          "h-8 w-full min-w-0 appearance-none rounded-md border border-input bg-background py-1 pr-7 pl-2 text-xs text-foreground transition-shadow duration-150 outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed motion-reduce:transition-none pointer-coarse:h-11",
          className,
        )}
      />
      <Icon
        icon={chevronDownIcon}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2 size-3 -translate-y-1/2 text-foreground"
      />
    </div>
  );
}
