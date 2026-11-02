import Link from "next/link";

interface MobileNavEntryProps {
  href: string;
  children: string;
}

export default function MobileNavEntry({
  href,
  children,
}: MobileNavEntryProps) {
  return (
    <Link
      href={href}
      className="flex w-full items-center border-b border-border py-5 text-base text-foreground transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
    >
      {children}
    </Link>
  );
}
