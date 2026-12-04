import { shareMetadata, discoveryDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Browse playgrounds",
  discoveryDescription,
  "/browse",
  false,
);

import { Suspense } from "react";
import Discovery from "@/components/Discovery/Discovery";
import Spinner from "@/components/Common/Spinner";
import { getCurrentProfile } from "@/lib/server/profiles";

async function Browse() {
  const profile = await getCurrentProfile();

  return <Discovery currentUsername={profile?.username ?? null} />;
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<Spinner page />}>
      <Browse />
    </Suspense>
  );
}
