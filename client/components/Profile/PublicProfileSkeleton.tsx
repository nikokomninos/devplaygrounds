"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

/** Mirrors the public profile header and cards during the server request. */
export default function PublicProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading public profile">
      <span className="sr-only">Loading public profile</span>
      <div aria-hidden="true">
        <div className="flex flex-col items-start gap-4 md:flex-row md:flex-wrap md:items-end">
          <div className="size-24 shrink-0 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
          <div className="flex w-full min-w-0 animate-pulse flex-col gap-1 motion-reduce:animate-none md:w-auto md:flex-row md:flex-wrap md:items-baseline md:gap-x-3">
            <div className="h-8 w-48 max-w-full rounded-sm bg-muted md:h-9" />
            <div className="h-6 w-32 rounded-sm bg-muted" />
          </div>
        </div>
        <div className="mt-6 max-w-prose animate-pulse space-y-2 motion-reduce:animate-none">
          <div className="h-3 w-full rounded-sm bg-muted" />
          <div className="h-3 w-3/4 rounded-sm bg-muted" />
        </div>
        <div className="mt-14">
          <h2 className="text-xl font-semibold tracking-tight">Playgrounds</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="min-w-0 animate-pulse rounded-md border border-border bg-card p-5 motion-reduce:animate-none"
              >
                <div className="mb-4 h-6 w-24 rounded-sm bg-muted" />
                <div className="h-7 w-3/4 rounded-sm bg-muted" />
                <div className="mt-2 h-15 space-y-2">
                  <div className="h-3 rounded-sm bg-muted" />
                  <div className="h-3 w-4/5 rounded-sm bg-muted" />
                </div>
                <div className="mt-4 h-6 w-32 rounded-full bg-muted" />
                <div className="mt-4 h-20 rounded-sm border border-border bg-muted p-3">
                  <div className="h-2 w-3/4 rounded-sm bg-border" />
                  <div className="mt-3 h-2 w-1/2 rounded-sm bg-border" />
                  <div className="mt-3 h-2 w-2/3 rounded-sm bg-border" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface PublicProfileContentProps {
  children: ReactNode;
}

/** Fades loaded profile content without restarting the route transition. */
export function PublicProfileContent({ children }: PublicProfileContentProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.15 }}
    >
      {children}
    </motion.div>
  );
}
