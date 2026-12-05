import { LanguagesProvider } from "@/lib/languages";
import PageTransition from "@/components/Common/PageTransition";
import TopNav from "@/components/Navigation/TopNav";
import NavigationGuard from "@/components/Common/NavigationGuard";

interface SiteLayoutProps {
  children: React.ReactNode;
}

export default function SiteLayout({ children }: SiteLayoutProps) {
  return (
    <LanguagesProvider>
      <NavigationGuard>
        <header className="has-[[data-mobile-search-open]]:sticky has-[[data-mobile-search-open]]:top-0 has-[[data-mobile-search-open]]:z-50">
          <TopNav />
        </header>
        <PageTransition>
          <main className="flex-1">{children}</main>
        </PageTransition>
      </NavigationGuard>
    </LanguagesProvider>
  );
}
