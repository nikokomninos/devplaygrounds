"use client";

import PulseLoader from "react-spinners/PulseLoader";

interface SpinnerProps {
  page?: boolean;
  label?: string;
  size?: number;
}

export default function Spinner({
  page = false,
  label = "Loading",
  size = 10,
}: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={
        page
          ? "fixed inset-x-0 top-10.5 bottom-0 z-10 grid place-items-center bg-background text-foreground md:top-12"
          : "inline-flex min-h-5 items-center justify-center align-middle"
      }
    >
      <span
        aria-hidden="true"
        className="inline-flex motion-reduce:[&_*]:animate-none!"
      >
        <PulseLoader color="currentColor" size={size} />
      </span>
    </span>
  );
}
