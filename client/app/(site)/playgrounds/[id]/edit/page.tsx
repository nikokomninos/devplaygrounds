import { shareMetadata, accountDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Edit playground",
  accountDescription,
  undefined,
  true,
);

import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";
import Spinner from "@/components/Common/Spinner";
import PlaygroundEditor from "@/components/Playgrounds/PlaygroundEditor";
import { requireOnboardedProfile } from "@/lib/server/profiles";
import { getPlayground } from "@/lib/server/playgrounds";

interface EditPlaygroundPageProps {
  params: Promise<{ id: string }>;
}

async function EditPlayground({ params }: EditPlaygroundPageProps) {
  const { id } = await params;
  await requireOnboardedProfile(`/playgrounds/${encodeURIComponent(id)}/edit`);
  const result = await getPlayground(id);

  if (!result.ok) {
    if (result.problem.status === 404) notFound();

    if (result.problem.status === 401) redirect("/sign-in");

    throw new Error("Unable to load this playground. Try again.");
  }

  const { userId } = await auth();

  if (!userId) redirect("/sign-in");

  return <PlaygroundEditor key={id} initial={result.data} accountId={userId} />;
}

export default function EditPlaygroundPage(props: EditPlaygroundPageProps) {
  return (
    <Suspense fallback={<Spinner page label="Loading playground" />}>
      <EditPlayground {...props} />
    </Suspense>
  );
}
