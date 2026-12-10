import { shareMetadata, discoveryDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Browse playgrounds",
  discoveryDescription,
  "/browse",
  false,
);

import { Suspense } from "react";
import Discovery from "@/components/Discovery/Discovery";
import { DiscoveryPageSkeleton } from "@/components/Discovery/DiscoverySkeleton";
import { getCurrentProfile } from "@/lib/server/profiles";

async function Browse() {
  const profile = await getCurrentProfile();

  return <Discovery currentUsername={profile?.username ?? null} />;
}

interface BrowsePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function BrowseWithQuery({ searchParams }: BrowsePageProps) {
  const params = await searchParams;

  return (
    <Suspense
      fallback={
        <DiscoveryPageSkeleton
          order={typeof params.order === "string" ? params.order : undefined}
          sort={typeof params.sort === "string" ? params.sort : undefined}
        />
      }
    >
      <Browse />
    </Suspense>
  );
}

export default function BrowsePage(props: BrowsePageProps) {
  return (
    <Suspense fallback={null}>
      <BrowseWithQuery {...props} />
    </Suspense>
  );
}
