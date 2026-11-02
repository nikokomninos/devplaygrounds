import PageTransition from "@/components/Common/PageTransition";
import TopNav from "@/components/Navigation/TopNav";

interface SiteLayoutProps {
  children: React.ReactNode;
}

export default function SiteLayout({ children }: SiteLayoutProps) {
  return (
    <>
      <header>
        <TopNav />
      </header>
      <PageTransition>
        <main className="flex-1">{children}</main>
      </PageTransition>
    </>
  );
}
