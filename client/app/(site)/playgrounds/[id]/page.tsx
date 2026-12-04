import { playgroundMetadata } from "@/lib/server/share-metadata";

export async function generateMetadata({
  params,
}: PageProps<"/playgrounds/[id]">) {
  return playgroundMetadata((await params).id);
}

import { Suspense } from "react";
import { notFound } from "next/navigation";
import Spinner from "@/components/Common/Spinner";
import PlaygroundReader from "@/components/Playgrounds/PlaygroundReader";
import { getPublicPlayground } from "@/lib/server/playgrounds";
import { getCurrentProfile } from "@/lib/server/profiles";

interface PublicPlaygroundPageProps {
  params: Promise<{ id: string }>;
}

async function PublicPlayground({ params }: PublicPlaygroundPageProps) {
  const { id } = await params;
  const result = await getPublicPlayground(id);

  if (!result.ok) {
    if (result.problem.status === 404) notFound();

    throw new Error("Unable to load this playground. Try again.");
  }

  const currentUser = await getCurrentProfile();

  return (
    <PlaygroundReader
      playground={result.data}
      isAuthor={currentUser?.username === result.data.author.username}
    />
  );
}

export default function PublicPlaygroundPage(props: PublicPlaygroundPageProps) {
  return (
    <Suspense fallback={<Spinner page label="Loading playground" />}>
      <PublicPlayground {...props} />
    </Suspense>
  );
}
