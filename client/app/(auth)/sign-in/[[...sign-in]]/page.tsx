import { shareMetadata, accountDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Sign in",
  accountDescription,
  undefined,
  true,
);

import Spinner from "@/components/Common/Spinner";
import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <Suspense fallback={<Spinner page />}>
      <SignIn
        fallback={<Spinner page />}
        appearance={{
          elements: {
            headerSubtitle: "hidden",
            formFieldInput__identifier: "focus:shadow-[0_0_0_1px_var(--ring)]!",
          },
        }}
      />
    </Suspense>
  );
}
