import { profileMetadata } from "@/lib/server/share-metadata";

export async function generateMetadata({
  params,
}: PageProps<"/users/[username]">) {
  return profileMetadata((await params).username);
}

import PlaygroundCard from "@/components/Playgrounds/PlaygroundCard";
import { listPublicPlaygrounds } from "@/lib/server/playgrounds";
import PublicProfileSkeleton, {
  PublicProfileContent,
} from "@/components/Profile/PublicProfileSkeleton";
import { Suspense } from "react";
import LinkButton from "@/components/Common/LinkButton";
import ProfileAvatar from "@/components/Profile/ProfileAvatar";
import { getCurrentProfile, getPublicProfile } from "@/lib/server/profiles";

interface PublicProfilePageProps {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ page?: string }>;
}

async function Profile({ params, searchParams }: PublicProfilePageProps) {
  const { username } = await params;
  const profile = await getPublicProfile(username);
  const currentUser = await getCurrentProfile();
  const query = await searchParams;
  const pageNumber = Number(query.page ?? 0);
  const page =
    Number.isSafeInteger(pageNumber) && pageNumber >= 0 ? pageNumber : 0;
  const result = await listPublicPlaygrounds(username, { page });

  if (!result.ok) throw new Error("Unable to load this author's playgrounds.");

  const playgrounds = result.data;

  return (
    <PublicProfileContent>
      <header className="flex flex-col items-start gap-4 md:flex-row md:flex-wrap md:items-end">
        <ProfileAvatar
          username={profile.username}
          imageUrl={profile.avatar_url}
          isOwner={currentUser?.username === profile.username}
        />
        <div className="flex w-full min-w-0 flex-col gap-1 md:w-auto md:flex-row md:flex-wrap md:items-baseline md:gap-x-3">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight wrap-anywhere md:text-3xl">
            {profile.display_name || profile.username}
          </h1>
          {profile.display_name && (
            <span className="wrap-anywhere">@{profile.username}</span>
          )}
        </div>
        {currentUser?.username === profile.username && (
          <LinkButton href="/settings/profile" variant="default">
            Edit profile
          </LinkButton>
        )}
      </header>
      {profile.bio && (
        <p className="mt-6 max-w-prose text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
          {profile.bio}
        </p>
      )}
      <section aria-labelledby="playgrounds-heading" className="mt-14">
        <h2
          id="playgrounds-heading"
          className="text-xl font-semibold tracking-tight"
        >
          Playgrounds
        </h2>
        {playgrounds.items.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            No published playgrounds on this page.
          </p>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {playgrounds.items.map((playground) => (
              <PlaygroundCard
                key={playground.id}
                playground={playground}
                publicView
                canManage={currentUser?.username === profile.username}
              />
            ))}
          </div>
        )}
        {(page > 0 ||
          (page + 1) * playgrounds.size < playgrounds.totalElements) && (
          <nav
            aria-label="Playground pages"
            className="mt-6 flex items-center gap-4"
          >
            {page > 0 && (
              <LinkButton
                href={`/users/${encodeURIComponent(username)}?page=${page - 1}`}
              >
                Previous
              </LinkButton>
            )}
            {(page + 1) * playgrounds.size < playgrounds.totalElements && (
              <LinkButton
                href={`/users/${encodeURIComponent(username)}?page=${page + 1}`}
              >
                Next
              </LinkButton>
            )}
          </nav>
        )}
      </section>
    </PublicProfileContent>
  );
}

export default function PublicProfilePage(props: PublicProfilePageProps) {
  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-12 md:px-12 md:py-16">
      <Suspense fallback={<PublicProfileSkeleton />}>
        <Profile {...props} />
      </Suspense>
    </div>
  );
}
