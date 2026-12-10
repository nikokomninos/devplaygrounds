"use client";

import { motion, useReducedMotion } from "motion/react";
import { Select, SelectItem } from "@/components/ui/select";

import { useRouter } from "next/navigation";
import LinkButton from "@/components/Common/LinkButton";
import type { PlaygroundPage } from "@/lib/playgrounds";
import { playgroundQuery } from "@/lib/playgrounds";
import PlaygroundCard from "./PlaygroundCard";

interface PlaygroundDashboardProps {
  data: PlaygroundPage;
  status?: "DRAFT" | "PUBLISHED";
  loading?: boolean;
  error?: string;
}

export default function PlaygroundDashboard({
  data,
  status,
  loading = false,
  error,
}: PlaygroundDashboardProps) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const pages = Math.max(1, Math.ceil(data.totalElements / data.size));
  const href = (page = 0, size = data.size) =>
    `/dashboard?${playgroundQuery({ page, size, status })}`;

  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <nav aria-label="Playground filters" className="flex gap-2">
          {([undefined, "DRAFT", "PUBLISHED"] as const).map((filter, index) => (
            <LinkButton
              key={filter ?? "all"}
              href={`/dashboard?${playgroundQuery({ page: 0, size: data.size, status: filter })}`}
              aria-current={status === filter ? "page" : undefined}
              className={
                status === filter ? "bg-accent text-accent-foreground" : ""
              }
            >
              {["All", "Drafts", "Published"][index]}
            </LinkButton>
          ))}
        </nav>
        <label className="flex items-center gap-2 text-sm">
          Per Page
          <Select
            aria-label="Playgrounds per page"
            value={data.size}
            onValueChange={(value) =>
              router.push(href(0, Number(value) as PlaygroundPage["size"]))
            }
          >
            {[10, 25, 50].map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size}
              </SelectItem>
            ))}
          </Select>
        </label>
      </div>
      {/* Loading completion should not replay a page transition. */}
      {loading ? (
        <div role="status" aria-label="Loading playgrounds">
          <span className="sr-only">Loading playgrounds</span>
          <div
            aria-hidden="true"
            className="grid gap-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <div
                key={index}
                className="min-w-0 animate-pulse rounded-md border border-border bg-card p-5 motion-reduce:animate-none"
              >
                <div className="mb-4 flex h-8 items-center justify-between gap-3">
                  <div className="h-6 w-24 rounded-sm bg-muted" />
                  <div className="h-6 w-16 rounded-sm bg-muted" />
                </div>
                <div className="h-7 w-3/4 rounded-sm bg-muted" />
                <div className="mt-2 h-15 space-y-2">
                  <div className="h-3 w-full rounded-sm bg-muted" />
                  <div className="h-3 w-4/5 rounded-sm bg-muted" />
                </div>
                <div className="mt-4 flex h-6 gap-2">
                  <div className="h-6 w-16 rounded-full bg-muted" />
                  <div className="h-6 w-20 rounded-full bg-muted" />
                </div>
                <div className="mt-4 h-36.5 rounded-sm border border-border bg-muted p-3">
                  <div className="space-y-3">
                    <div className="h-2 w-3/4 rounded-sm bg-border" />
                    <div className="h-2 w-1/2 rounded-sm bg-border" />
                    <div className="h-2 w-2/3 rounded-sm bg-border" />
                  </div>
                </div>
                <div className="mt-5 h-4 w-28 rounded-sm bg-muted" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <motion.div
          key={status ?? "all"}
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.15 }}
        >
          {error ? (
            <div role="alert">
              <p>{error}</p>
              <LinkButton href={href(data.page)}>Try again</LinkButton>
            </div>
          ) : data.items.length ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.items.map((item) => (
                <PlaygroundCard
                  key={item.id}
                  playground={item}
                  onChange={() => router.refresh()}
                />
              ))}
            </div>
          ) : (
            <div>
              <p className="mb-4">
                {status === "PUBLISHED"
                  ? "No published playgrounds yet."
                  : "No playgrounds here yet. Create one to get started."}
              </p>
              <LinkButton href="/playgrounds/new" variant="constructive">
                New Playground
              </LinkButton>
            </div>
          )}
        </motion.div>
      )}
      <nav
        aria-label="Pagination"
        className="mt-8 flex items-center justify-between gap-3"
      >
        <span className="text-sm">
          Page {data.page + 1} of {pages} · {data.totalElements} playgrounds
        </span>
        <div className="flex gap-2">
          {data.page > 0 && (
            <LinkButton href={href(data.page - 1)}>Previous</LinkButton>
          )}
          {data.page + 1 < pages && (
            <LinkButton href={href(data.page + 1)}>Next</LinkButton>
          )}
        </div>
      </nav>
    </>
  );
}
