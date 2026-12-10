"use client";

import { Input } from "@/components/ui/input";
import { Select, SelectItem } from "@/components/ui/select";

/** Matches public result cards while page or results requests are pending. */
interface DiscoverySkeletonProps {
  hasUsers: boolean;
  usersOnly: boolean;
}

export default function DiscoverySkeleton({
  hasUsers,
  usersOnly,
}: DiscoverySkeletonProps) {
  return (
    <div role="status" aria-label="Loading discovery results">
      <span className="sr-only">Loading discovery results</span>
      <div aria-hidden="true">
        {hasUsers && (
          <div className="mb-10">
            <div
              className={`mb-4 h-7 w-20 rounded-sm bg-muted ${usersOnly ? "" : "md:hidden"}`}
            />
            <div className="grid gap-4 lg:grid-cols-2">
              {Array.from({ length: 2 }, (_, index) => (
                <div
                  key={index}
                  className="animate-pulse rounded-md border border-border bg-card p-4 motion-reduce:animate-none"
                >
                  <div className="flex items-center gap-3">
                    <div className="size-12 shrink-0 rounded-md bg-muted" />
                    <div className="grow space-y-2">
                      <div className="h-4 w-3/4 rounded-sm bg-muted" />
                      <div className="h-3 w-1/2 rounded-sm bg-muted" />
                    </div>
                  </div>
                  <div className="mt-3 h-10 rounded-sm bg-muted" />
                  <div className="mt-3 h-4 w-32 rounded-sm bg-muted" />
                </div>
              ))}
            </div>
          </div>
        )}
        {!usersOnly && (
          <div>
            <div
              className={`mb-4 h-7 w-32 rounded-sm bg-muted ${hasUsers ? "" : "md:hidden"}`}
            />
            <div className="grid gap-5 lg:grid-cols-2">
              {Array.from({ length: 4 }, (_, index) => (
                <div
                  key={index}
                  className="min-w-0 animate-pulse rounded-md border border-border bg-card p-5 motion-reduce:animate-none"
                >
                  <div className="mb-4 h-6 w-24 rounded-sm bg-muted" />
                  <div className="mb-3 h-6 w-32 rounded-sm bg-muted" />
                  <div className="h-7 w-3/4 rounded-sm bg-muted" />
                  <div className="mt-2 h-15 space-y-2">
                    <div className="h-3 rounded-sm bg-muted" />
                    <div className="h-3 w-4/5 rounded-sm bg-muted" />
                  </div>
                  <div className="mt-4 h-6 w-32 rounded-full bg-muted" />
                  <div className="mt-4 h-30 rounded-sm border border-border bg-muted p-3">
                    <div className="h-2 w-3/4 rounded-sm bg-border" />
                    <div className="mt-3 h-2 w-1/2 rounded-sm bg-border" />
                  </div>
                  <div className="mt-5 h-4 w-28 rounded-sm bg-muted" />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Keeps filter loading identical before and after the page shell mounts. */
export function FilterOptionsSkeleton({
  kind,
}: {
  kind: "languages" | "tags";
}) {
  const widths =
    kind === "languages"
      ? ["w-8", "w-12", "w-16"]
      : ["w-16", "w-8", "w-24", "w-12", "w-20", "w-10"];

  return (
    <div role="status" aria-label={`Loading ${kind}`}>
      <span className="sr-only">Loading {kind}</span>
      <div
        aria-hidden="true"
        className={`animate-pulse motion-reduce:animate-none ${kind === "languages" ? "space-y-2 pb-2" : "space-y-3"}`}
      >
        {widths.map((width) => (
          <div key={width} className="flex h-4 items-center gap-2">
            <div className="size-3 shrink-0 rounded-xs border border-input bg-background" />
            <div className={`h-3 rounded-sm bg-muted ${width}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

interface DiscoveryPageSkeletonProps {
  query?: string;
  scope?: string;
  sort?: string;
}

export function DiscoveryPageSkeleton({
  query = "",
  scope = "all",
  sort = query ? "relevance" : "published",
}: DiscoveryPageSkeletonProps) {
  const usersOnly = Boolean(query) && scope === "users";
  const hasUsers = Boolean(query) && (scope === "all" || usersOnly);

  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-12 md:px-12 md:py-16">
      <div
        className={`grid gap-x-8 ${usersOnly ? "" : "md:grid-cols-[12rem_minmax(0,1fr)] md:grid-rows-[min-content_1fr]"}`}
      >
        <header className="mb-8 min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {query ? "Search Results" : "Browse"}
          </h1>
          {query && (
            <p className="mt-2 text-sm wrap-anywhere text-muted-foreground">
              Results for “{query}”
            </p>
          )}
        </header>
        {!usersOnly && (
          <div className="hidden space-y-6 md:block">
            <div>
              <p className="mb-3 text-sm font-medium">Language</p>
              <FilterOptionsSkeleton kind="languages" />
            </div>
            <div>
              <p className="mb-3 text-sm font-medium">Tags</p>
              <Input
                aria-label="Search tags"
                placeholder="Search tags"
                className="disabled:opacity-100"
                disabled
              />
              <div className="mt-3 max-h-72 overflow-y-auto p-1">
                <FilterOptionsSkeleton kind="tags" />
              </div>
            </div>
          </div>
        )}
        <div
          className={
            usersOnly
              ? "min-w-0"
              : "min-w-0 md:col-start-2 md:row-span-2 md:row-start-1"
          }
        >
          {!usersOnly && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 md:min-h-9">
              <p className="hidden text-xl font-semibold md:block">
                {hasUsers ? "Users" : "Playgrounds"}
              </p>
              <div className="flex min-h-6 items-center rounded-md border border-input px-2 text-xs md:hidden">
                Filters
              </div>
              <div className="ml-auto flex items-center gap-2 text-sm">
                Sort
                <Select
                  aria-label="Sort playgrounds"
                  value={sort}
                  disabled
                  onValueChange={() => {}}
                  className="disabled:opacity-100"
                >
                  {query && (
                    <SelectItem value="relevance">Relevance</SelectItem>
                  )}
                  <SelectItem value="published">Recently Published</SelectItem>
                  <SelectItem value="updated">Recently Updated</SelectItem>
                </Select>
              </div>
            </div>
          )}
          <DiscoverySkeleton hasUsers={hasUsers} usersOnly={usersOnly} />
        </div>
      </div>
    </div>
  );
}
