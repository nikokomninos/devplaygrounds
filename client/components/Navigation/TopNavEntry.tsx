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
      className="flex w-fit cursor-pointer items-center gap-1 px-2 text-sm transition-opacity duration-75 hover:opacity-85 motion-reduce:transition-none"
    >
      {children}
    </Link>
  );
}
