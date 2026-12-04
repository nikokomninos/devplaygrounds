import { shareMetadata, accountDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Choose your username",
  accountDescription,
  undefined,
  true,
);

import Spinner from "@/components/Common/Spinner";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import OnboardingForm from "@/components/Profile/OnboardingForm";
import { onboardingDestination } from "@/lib/profiles";
import { requireProfile } from "@/lib/server/profiles";

async function Onboarding({ searchParams }: PageProps<"/onboarding">) {
  const returnTo = onboardingDestination((await searchParams).returnTo);
  const profile = await requireProfile(
    returnTo === "/dashboard"
      ? "/onboarding"
      : `/onboarding?returnTo=${encodeURIComponent(returnTo)}`,
  );

  if (profile.onboarding_complete) redirect(returnTo);

  return <OnboardingForm returnTo={returnTo} />;
}

export default function OnboardingPage(props: PageProps<"/onboarding">) {
  return (
    <Suspense fallback={<Spinner page />}>
      <Onboarding {...props} />
    </Suspense>
  );
}
