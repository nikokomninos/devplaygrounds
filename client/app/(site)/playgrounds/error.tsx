"use client";
import Button from "@/components/Common/Button";

export default function PlaygroundError({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-6 py-16">
      <h1 className="mb-4 text-xl">Unable to load this playground</h1>
      <p className="mb-6">
        Your saved content has not been changed. Check your connection and try
        again.
      </p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
