import { shareMetadata, accountDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Create playground",
  accountDescription,
  undefined,
  true,
);

import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Spinner from "@/components/Common/Spinner";
import PlaygroundEditor from "@/components/Playgrounds/PlaygroundEditor";
import { requireOnboardedProfile } from "@/lib/server/profiles";

async function NewPlayground() {
  await requireOnboardedProfile("/playgrounds/new");
  const { userId } = await auth();

  if (!userId) redirect("/sign-in");

  return <PlaygroundEditor initial={null} accountId={userId} />;
}

export default function NewPlaygroundPage() {
  return (
    <Suspense fallback={<Spinner page label="Loading playground" />}>
      <NewPlayground />
    </Suspense>
  );
}
