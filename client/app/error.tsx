"use client";

import Button from "@/components/Common/Button";

interface ErrorPageProps {
  retry: () => void;
}

export default function ErrorPage({ retry }: ErrorPageProps) {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-6 py-12 md:px-12 md:py-16">
      <h1 className="text-2xl font-semibold tracking-tight">
        Unable to load page
      </h1>
      <Button onClick={retry}>Try again</Button>
    </div>
  );
}
