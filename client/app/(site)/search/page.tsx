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
import Spinner from "@/components/Common/Spinner";
import { getCurrentProfile } from "@/lib/server/profiles";

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function Search({ searchParams }: SearchPageProps) {
  const query = await searchParams;

  if (typeof query.q !== "string" || !query.q.trim()) redirect("/browse");

  const profile = await getCurrentProfile();

  return <Discovery currentUsername={profile?.username ?? null} />;
}

export default function SearchPage(props: SearchPageProps) {
  return (
    <Suspense fallback={<Spinner page />}>
      <Search {...props} />
    </Suspense>
  );
}
