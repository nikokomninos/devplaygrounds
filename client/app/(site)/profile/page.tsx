import { shareMetadata, accountDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Profile",
  accountDescription,
  undefined,
  true,
);

import Spinner from "@/components/Common/Spinner";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireOnboardedProfile } from "@/lib/server/profiles";

async function MyProfile() {
  const profile = await requireOnboardedProfile("/profile");

  return redirect(`/users/${profile.username}`);
}

export default function MyProfilePage() {
  return (
    <Suspense fallback={<Spinner page />}>
      <MyProfile />
    </Suspense>
  );
}
