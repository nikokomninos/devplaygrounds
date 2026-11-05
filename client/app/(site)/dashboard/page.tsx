import { Suspense } from "react";
import { redirect } from "next/navigation";
import Spinner from "@/components/Common/Spinner";
import LinkButton from "@/components/Common/LinkButton";
import PlaygroundDashboard from "@/components/Playgrounds/PlaygroundDashboard";
import { requireOnboardedProfile } from "@/lib/server/profiles";
import { listPlaygrounds } from "@/lib/server/playgrounds";
import { playgroundQuery } from "@/lib/playgrounds";
import type { PlaygroundQuery } from "@/lib/playgrounds";

interface DashboardPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function Dashboard({ searchParams }: DashboardPageProps) {
  await requireOnboardedProfile("/dashboard");
  const params = await searchParams;
  const query: PlaygroundQuery = {
    page:
      typeof params.page === "string" &&
      /^\d+$/.test(params.page) &&
      Number(params.page) <= 2_147_483_647
        ? Number(params.page)
        : 0,
    size: params.size === "25" ? 25 : params.size === "50" ? 50 : 10,
    status:
      params.status === "DRAFT" || params.status === "PUBLISHED"
        ? params.status
        : undefined,
  };
  const result = await listPlaygrounds(query);
  if (!result.ok)
    return (
      <div role="alert">
        <p className="mb-4">{result.problem.detail}</p>
        <LinkButton href="/dashboard">Try again</LinkButton>
      </div>
    );
  const lastPage = Math.max(
    0,
    Math.ceil(result.data.totalElements / result.data.size) - 1,
  );
  if (result.data.page > lastPage)
    redirect(`/dashboard?${playgroundQuery({ ...query, page: lastPage })}`);
  return <PlaygroundDashboard data={result.data} status={query.status} />;
}

export default function DashboardPage(props: DashboardPageProps) {
  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-10 md:px-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          Your playgrounds
        </h1>
        <LinkButton href="/playgrounds/new" variant="constructive">
          New playground
        </LinkButton>
      </div>
      <Suspense fallback={<Spinner page label="Loading playgrounds" />}>
        <Dashboard {...props} />
      </Suspense>
    </div>
  );
}
