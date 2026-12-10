import { shareMetadata, accountDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Dashboard",
  accountDescription,
  undefined,
  true,
);

import { Suspense } from "react";
import { redirect } from "next/navigation";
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
    sort: typeof params.sort === "string" ? params.sort : undefined,
    order: typeof params.order === "string" ? params.order : undefined,
    language: typeof params.language === "string" ? params.language : undefined,
    status:
      params.status === "DRAFT" || params.status === "PUBLISHED"
        ? params.status
        : undefined,
  };

  const empty = {
    items: [],
    page: query.page ?? 0,
    size: query.size ?? 10,
    totalElements: 0,
  };

  return (
    <Suspense
      fallback={
        <PlaygroundDashboard
          data={empty}
          status={query.status}
          language={query.language}
          sort={query.sort}
          order={query.order}
          loading
        />
      }
    >
      <DashboardResults query={query} />
    </Suspense>
  );
}

async function DashboardResults({ query }: { query: PlaygroundQuery }) {
  const result = await listPlaygrounds(query);

  if (!result.ok)
    return (
      <PlaygroundDashboard
        data={{
          items: [],
          page: query.page ?? 0,
          size: query.size ?? 10,
          totalElements: 0,
        }}
        status={query.status}
        language={query.language}
        sort={query.sort}
        order={query.order}
        error={result.problem.detail}
      />
    );

  const lastPage = Math.max(
    0,
    Math.ceil(result.data.totalElements / result.data.size) - 1,
  );

  if (result.data.page > lastPage)
    redirect(`/dashboard?${playgroundQuery({ ...query, page: lastPage })}`);

  return (
    <PlaygroundDashboard
      data={result.data}
      status={query.status}
      language={query.language}
      sort={query.sort}
      order={query.order}
    />
  );
}

export default function DashboardPage(props: DashboardPageProps) {
  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10 md:px-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          Your Playgrounds
        </h1>
        <LinkButton href="/playgrounds/new" variant="constructive">
          New Playground
        </LinkButton>
      </div>
      <Suspense fallback={null}>
        <Dashboard {...props} />
      </Suspense>
    </div>
  );
}
