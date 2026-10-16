import DropdownMenuElement from "../Common/DropdownMenuElement";

interface TopNavDropdownElementProps {
  children: string;
  href: string;
}

/**
 * Displays a link in the navigation dropdown using DropdownMenuElement
 */
export default function TopNavDropdownElement({
  children,
  href,
}: TopNavDropdownElementProps) {
  return <DropdownMenuElement href={href}>{children}</DropdownMenuElement>;
}
