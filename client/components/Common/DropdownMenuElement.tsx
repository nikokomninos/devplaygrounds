import type { ComponentProps } from "react";
import Link from "next/link";

interface DropdownMenuElementProps extends Pick<
  ComponentProps<"button">,
  "onClick"
> {
  children: string;
  href?: string;
}

/**
 * Displays an item in the dropdown menu. Renders a link if href is
 * provided, or a button that calls onClick otherwise
 */
export default function DropdownMenuElement({
  children,
  onClick,
  href,
}: DropdownMenuElementProps) {
  const className =
    "block w-full cursor-pointer rounded-sm p-2 text-right text-xs transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none";

  if (href !== undefined) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={className}>
      {children}
    </button>
  );
}
