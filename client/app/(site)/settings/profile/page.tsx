import { shareMetadata, accountDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Edit profile",
  accountDescription,
  undefined,
  true,
);

import Spinner from "@/components/Common/Spinner";
import { Suspense } from "react";
import ProfileForm from "@/components/Profile/ProfileForm";
import { requireOnboardedProfile } from "@/lib/server/profiles";

async function ProfileSettings() {
  const profile = await requireOnboardedProfile("/settings/profile");

  return <ProfileForm profile={profile} />;
}

export default function ProfileSettingsPage() {
  return (
    <div className="mx-auto w-full max-w-xl px-6 py-12 md:px-12 md:py-16">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">
        Edit profile
      </h1>
      <div>
        <Suspense fallback={<Spinner page />}>
          <ProfileSettings />
        </Suspense>
      </div>
    </div>
  );
}
