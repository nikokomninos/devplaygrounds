import Logo from "@/components/Navigation/Logo";

export default function NotFound() {
  return (
    <div className="grid min-h-svh place-items-center px-6 py-12 text-center">
      <div className="flex flex-col items-center gap-3">
        <Logo />
        <h1 className="text-sm">Page not found</h1>
      </div>
    </div>
  );
}
