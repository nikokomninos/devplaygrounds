import Spinner from "@/components/Common/Spinner";
import { Suspense } from "react";
import LinkButton from "@/components/Common/LinkButton";
import { requireOnboardedProfile } from "@/lib/server/profiles";

async function Dashboard() {
  const profile = await requireOnboardedProfile("/dashboard");
  return (
    <nav aria-label="Dashboard" className="flex flex-wrap gap-3">
      <LinkButton href={`/users/${profile.username}`}>My profile</LinkButton>
      <LinkButton href="/settings/profile">Edit profile</LinkButton>
    </nav>
  );
}

export default function DashboardPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-12 md:px-12 md:py-16">
      <h1 className="mb-10 text-2xl font-semibold tracking-tight">Dashboard</h1>
      <Suspense fallback={<Spinner page />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}
