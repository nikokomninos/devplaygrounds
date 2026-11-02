import Spinner from "@/components/Common/Spinner";
import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <Suspense fallback={<Spinner page />}>
      <SignIn
        fallback={<Spinner page />}
        appearance={{ elements: { headerSubtitle: "hidden" } }}
      />
    </Suspense>
  );
}
