"use client";
import Spinner from "@/components/Common/Spinner";
import { ViewTransition } from "react";

import Select from "@/components/Common/Select";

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
          Per page
          <Select
            aria-label="Playgrounds per page"
            value={data.size}
            onChange={(event) =>
              router.push(
                href(0, Number(event.target.value) as PlaygroundPage["size"]),
              )
            }
          >
            {[10, 25, 50].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <ViewTransition name="playground-results" default="page-fade">
        {loading ? (
          <Spinner label="Loading playgrounds" />
        ) : error ? (
          <div role="alert">
            <p>{error}</p>
            <LinkButton href={href(data.page)}>Try again</LinkButton>
          </div>
        ) : data.items.length ? (
          <div className="grid gap-5 md:grid-cols-2">
            {data.items.map((item) => (
              <PlaygroundCard
                key={item.id}
                playground={item}
                onChange={() => router.refresh()}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-border bg-card p-8 text-card-foreground">
            <p className="mb-4">
              {status === "PUBLISHED"
                ? "No published playgrounds yet."
                : "No playgrounds here yet. Create one to get started."}
            </p>
            <LinkButton href="/playgrounds/new" variant="constructive">
              New playground
            </LinkButton>
          </div>
        )}
      </ViewTransition>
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
