import PageTransition from "@/components/Common/PageTransition";
import Logo from "@/components/Navigation/Logo";

interface AuthLayoutProps {
  children: React.ReactNode;
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex h-16 shrink-0 items-center justify-center px-6 md:h-20">
        <Logo />
      </header>
      <PageTransition>
        <main className="grid flex-1 place-items-center px-6 py-12">
          {children}
        </main>
      </PageTransition>
    </div>
  );
}
