import Link from "next/link";
import MetadataText from "@/components/Playgrounds/MetadataText";
import SourcePreview from "@/components/Playgrounds/SourcePreview";
import { listPublicPlaygrounds } from "@/lib/server/playgrounds";
import Spinner from "@/components/Common/Spinner";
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
    <>
      <header className="flex flex-wrap items-end gap-4">
        <ProfileAvatar
          username={profile.username}
          imageUrl={profile.avatar_url}
          isOwner={currentUser?.username === profile.username}
        />
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-all md:text-3xl">
            {profile.display_name || profile.username}
          </h1>
          {profile.display_name && (
            <span className="break-all">@{profile.username}</span>
          )}
        </div>
        {currentUser?.username === profile.username && (
          <LinkButton href="/settings/profile">Edit profile</LinkButton>
        )}
      </header>
      {profile.bio && (
        <p className="mt-6 max-w-prose leading-relaxed wrap-anywhere whitespace-pre-wrap">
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
              <article
                key={playground.id}
                className="min-w-0 rounded-md border border-border bg-card p-5 text-card-foreground"
              >
                <h3 className="text-lg font-medium break-words">
                  <Link
                    href={`/playgrounds/${playground.id}`}
                    className="transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
                  >
                    <MetadataText value={playground.title} />
                  </Link>
                </h3>
                <p className="mt-2 text-sm leading-relaxed">
                  <MetadataText value={playground.description} />
                </p>
                <pre
                  aria-label="Code preview"
                  className="mt-4 max-h-30 overflow-hidden rounded-sm border border-border bg-muted p-3 font-mono text-xs text-foreground"
                >
                  <SourcePreview source={playground.source_preview} />
                </pre>
              </article>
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
    </>
  );
}

export default function PublicProfilePage(props: PublicProfilePageProps) {
  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-12 md:px-12 md:py-16">
      <Suspense fallback={<Spinner page />}>
        <Profile {...props} />
      </Suspense>
    </div>
  );
}
