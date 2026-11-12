import Spinner from "@/components/Common/Spinner";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import OnboardingForm from "@/components/Profile/OnboardingForm";
import { requireProfile } from "@/lib/server/profiles";

async function Onboarding() {
  const profile = await requireProfile("/onboarding");

  if (profile.onboarding_complete) redirect("/dashboard");

  return <OnboardingForm />;
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<Spinner page />}>
      <Onboarding />
    </Suspense>
  );
}
