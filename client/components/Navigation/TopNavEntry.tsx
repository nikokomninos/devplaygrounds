import Link from "next/link";

interface TopNavEntryProps {
  children: string;
  href: string;
}

/**
 * Displays the given text as a link in the top navigation bar
 */
export default function TopNavEntry({ children, href }: TopNavEntryProps) {
  return (
    <Link
      href={href}
      className="flex min-h-7 w-fit cursor-pointer items-center gap-1 px-2 text-xs font-medium transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:min-h-11"
    >
      {children}
    </Link>
  );
}
