import TopNav from "@/components/Navigation/TopNav";

export default function LandingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <header>
        <TopNav />
      </header>
      <main className="flex-1">{children}</main>
    </>
  );
}
