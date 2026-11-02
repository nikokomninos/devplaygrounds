import Spinner from "@/components/Common/Spinner";
import { Suspense } from "react";
import LinkButton from "@/components/Common/LinkButton";
import ProfileAvatar from "@/components/Profile/ProfileAvatar";
import { getCurrentProfile, getPublicProfile } from "@/lib/server/profiles";

interface PublicProfilePageProps {
  params: Promise<{ username: string }>;
}

async function Profile({ params }: PublicProfilePageProps) {
  const { username } = await params;
  const profile = await getPublicProfile(username);
  const currentUser = await getCurrentProfile();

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
      </section>
    </>
  );
}

export default function PublicProfilePage({ params }: PublicProfilePageProps) {
  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-12 md:px-12 md:py-16">
      <Suspense fallback={<Spinner page />}>
        <Profile params={params} />
      </Suspense>
    </div>
  );
}
