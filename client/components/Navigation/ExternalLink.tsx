import { Icon, type IconifyIcon } from "@iconify/react/offline";
import Link from "next/link";

interface ExternalLinkProps {
  icon: IconifyIcon;
  href: string;
  label: string;
}

/**
 * Displays the given icon as a link that opens in a new tab.
 * Uses label as the accessible name of the link
 */
export default function ExternalLink({ icon, href, label }: ExternalLinkProps) {
  return (
    <Link
      href={href}
      target="_blank"
      aria-label={label}
      className="text-muted-foreground transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
    >
      <Icon icon={icon} width={16} height={16} aria-hidden={true} />
    </Link>
  );
}
