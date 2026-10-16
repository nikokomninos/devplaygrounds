import { LucideCode } from "lucide-react";
import Logo from "./Logo";
import ThemeMenu from "./ThemeMenu";
import ExternalLink from "./ExternalLink";
import TopNavDropdown from "./TopNavDropdown";
import TopNavDropdownElement from "./TopNavDropdownElement";

/**
 * Displays the top navigation bar. Contains the site logo,
 * navigation links, theme menu, and external links
 */
export default function TopNav() {
  return (
    <nav className="flex h-12 w-full items-center justify-between bg-background px-20 py-10">
      <Logo />
      <div className="flex items-center gap-3">
        <TopNavDropdown label="About">
          <TopNavDropdownElement href="/faq">FAQ</TopNavDropdownElement>
        </TopNavDropdown>
        <div aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
        <ThemeMenu />
        <ExternalLink
          icon={LucideCode}
          href="https://github.com/nikokomninos/devplaygrounds"
          label="Github link"
        />
      </div>
    </nav>
  );
}
