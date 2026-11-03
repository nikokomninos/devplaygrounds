import PageTransition from "@/components/Common/PageTransition";
import TopNav from "@/components/Navigation/TopNav";
import NavigationGuard from "@/components/Common/NavigationGuard";

interface SiteLayoutProps {
  children: React.ReactNode;
}

export default function SiteLayout({ children }: SiteLayoutProps) {
  return (
    <NavigationGuard>
      <header>
        <TopNav />
      </header>
      <PageTransition>
        <main className="flex-1">{children}</main>
      </PageTransition>
    </NavigationGuard>
  );
}
