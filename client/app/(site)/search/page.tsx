import { shareMetadata, discoveryDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Search",
  discoveryDescription,
  undefined,
  true,
);

import { Suspense } from "react";
import { redirect } from "next/navigation";
import Discovery from "@/components/Discovery/Discovery";
import { DiscoveryPageSkeleton } from "@/components/Discovery/DiscoverySkeleton";
import { getCurrentProfile } from "@/lib/server/profiles";

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function Search({ searchParams }: SearchPageProps) {
  const query = await searchParams;

  if (typeof query.q !== "string" || !query.q.trim()) redirect("/browse");

  return (
    <Suspense
      fallback={
        <DiscoveryPageSkeleton
          query={query.q.trim()}
          scope={typeof query.scope === "string" ? query.scope : "all"}
          order={typeof query.order === "string" ? query.order : undefined}
          sort={typeof query.sort === "string" ? query.sort : undefined}
        />
      }
    >
      <SearchResults />
    </Suspense>
  );
}

async function SearchResults() {
  const profile = await getCurrentProfile();

  return <Discovery currentUsername={profile?.username ?? null} />;
}

export default function SearchPage(props: SearchPageProps) {
  return (
    <Suspense fallback={null}>
      <Search {...props} />
    </Suspense>
  );
}
