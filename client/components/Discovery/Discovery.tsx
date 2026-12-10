"use client";

import { useLanguages } from "@/lib/languages";

/** Shares URL-driven public results and filters between Browse and search. */
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import DiscoverySkeleton, { FilterOptionsSkeleton } from "./DiscoverySkeleton";
import PlaygroundCard from "@/components/Playgrounds/PlaygroundCard";
import ProfileAvatar from "@/components/Profile/ProfileAvatar";
import Dialog from "@/components/Common/Dialog";
import LinkButton from "@/components/Common/LinkButton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectItem } from "@/components/ui/select";
import type { DiscoveryPage, DiscoveryResults } from "@/lib/discovery";

interface FiltersProps {
  language: string[];
  tags: string[];
  mobile?: boolean;
  onApply: (language: string[], tags: string[]) => void;
}

function Filters({ language, tags, mobile = false, onApply }: FiltersProps) {
  const {
    languages,
    error: languageError,
    retry: retryLanguages,
  } = useLanguages();
  const reduceMotion = useReducedMotion();
  const [draftLanguage, setDraftLanguage] = useState(language);
  const [draftTags, setDraftTags] = useState(tags);
  const [query, setQuery] = useState("");
  const [available, setAvailable] = useState<string[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/discovery/tags", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load tags");

        const values: string[] = await response.json();

        if (!controller.signal.aborted) {
          setAvailable(values);
          setError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });

    return () => controller.abort();
  }, [retry]);

  const selectedLanguage = mobile ? draftLanguage : language;
  const selectedTags = mobile ? draftTags : tags;
  const choices = [...new Set([...(available ?? []), ...selectedTags])]
    .filter((tag) => tag.toLowerCase().includes(query.toLowerCase()))
    .sort();

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="mb-3 text-sm font-medium">Language</legend>
        {languageError ? (
          <div role="alert">
            <p>Unable to load languages.</p>
            <Button onClick={retryLanguages}>Retry languages</Button>
          </div>
        ) : !languages ? (
          <FilterOptionsSkeleton kind="languages" />
        ) : (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.15 }}
          >
            {languages.map((item) => (
              <label
                key={item.key}
                className="mb-2 flex items-center gap-2 text-xs"
              >
                <Checkbox
                  checked={selectedLanguage.includes(item.key)}
                  onCheckedChange={(checked) => {
                    const next =
                      checked === true
                        ? [...selectedLanguage, item.key]
                        : selectedLanguage.filter(
                            (value) => value !== item.key,
                          );
                    if (mobile) setDraftLanguage(next);
                    else onApply(next, selectedTags);
                  }}
                />
                {item.name}
              </label>
            ))}
          </motion.div>
        )}
      </fieldset>
      <fieldset>
        <legend className="mb-3 text-sm font-medium">Tags</legend>
        <Input
          aria-label="Search tags"
          placeholder="Search tags"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="mt-3 max-h-72 space-y-3 overflow-y-auto p-1">
          {error ? (
            <div role="alert" className="text-sm">
              <p>Unable to load tags.</p>
              <Button
                variant="outline"
                className="mt-2"
                onClick={() => setRetry((value) => value + 1)}
              >
                Retry tags
              </Button>
            </div>
          ) : available === null ? (
            <FilterOptionsSkeleton kind="tags" />
          ) : choices.length ? (
            <motion.div
              className="space-y-3"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduceMotion ? 0 : 0.15 }}
            >
              {choices.map((tag) => (
                <label
                  key={tag}
                  className="flex items-center gap-2 text-xs break-all"
                >
                  <Checkbox
                    checked={selectedTags.includes(tag)}
                    onCheckedChange={(checked) => {
                      const next =
                        checked === true
                          ? [...selectedTags, tag]
                          : selectedTags.filter((value) => value !== tag);

                      if (mobile) setDraftTags(next);
                      else onApply(selectedLanguage, next);
                    }}
                  />
                  {tag}
                </label>
              ))}
            </motion.div>
          ) : (
            <p className="text-sm text-muted-foreground">No tags found.</p>
          )}
        </div>
      </fieldset>
      {mobile && (
        <Button onClick={() => onApply(draftLanguage, draftTags)}>
          Apply filters
        </Button>
      )}
    </div>
  );
}

interface HighlightProps {
  text: string;
  query: string;
}

function Highlight({ text, query }: HighlightProps) {
  const words = [...new Set(query.trim().split(/\s+/).filter(Boolean))];

  if (!words.length) return text;

  const expression = new RegExp(
    `(${words
      .sort((a, b) => b.length - a.length)
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|")})`,
    "gi",
  );

  return text.split(expression).map((part, index) =>
    index % 2 ? (
      <mark key={index} className="rounded-sm bg-accent text-accent-foreground">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

interface PaginationProps {
  data: DiscoveryPage<unknown>;
  label: string;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
}

function Pagination({ data, label, onPage, onSize }: PaginationProps) {
  return (
    <nav
      aria-label={`${label} pages`}
      className="mt-6 flex flex-wrap items-center justify-between gap-4"
    >
      <span className="text-sm text-muted-foreground">
        Page {data.page + 1} of{" "}
        {Math.max(1, Math.ceil(data.totalElements / data.size))} ·{" "}
        {data.totalElements} {data.totalElements === 1 ? "result" : "results"}
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          disabled={data.page === 0}
          onClick={() => onPage(data.page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          disabled={(data.page + 1) * data.size >= data.totalElements}
          onClick={() => onPage(data.page + 1)}
        >
          Next
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        Per Page
        <Select
          aria-label="Results per page"
          value={data.size}
          onValueChange={(value) => onSize(Number(value))}
        >
          {[10, 25, 50].map((size) => (
            <SelectItem key={size} value={String(size)}>
              {size}
            </SelectItem>
          ))}
        </Select>
      </label>
    </nav>
  );
}

interface DiscoveryProps {
  currentUsername: string | null;
}

interface ResultState {
  key: string;
  data?: DiscoveryResults;
  error?: string;
}

export default function Discovery({ currentUsername }: DiscoveryProps) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const pathname = usePathname();
  const params = useSearchParams();
  const query = pathname === "/search" ? (params.get("q") ?? "").trim() : "";
  const usersOnly = query !== "" && params.get("scope") === "users";
  const scope = query ? (params.get("scope") ?? "all") : "all";
  const sort = params.get("sort") ?? (query ? "relevance" : "published");
  const language = [...new Set(params.getAll("language"))];
  const {
    languages,
    error: languageError,
    retry: retryLanguages,
  } = useLanguages();
  const invalidLanguages = languages
    ? language.filter((key) => !languages.some((item) => item.key === key))
    : [];
  const tags = params.getAll("tags");
  const [mobileFilters, setMobileFilters] = useState(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<ResultState | null>(null);
  const apiParams = new URLSearchParams(params.toString());
  apiParams.set("q", query);
  apiParams.set("scope", scope);
  apiParams.set("sort", sort);
  const apiQuery = apiParams.toString();
  const resultKey = `${apiQuery}:${retry}`;
  const current = result?.key === resultKey ? result : null;

  useEffect(() => {
    const controller = new AbortController();

    fetch(`/api/discovery?${apiQuery}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error("Unable to load discovery results. Try again.");

        const data: DiscoveryResults = await response.json();

        // Old searches must never replace results for a newer URL.
        if (!controller.signal.aborted) setResult({ key: resultKey, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            key: resultKey,
            error:
              error instanceof Error
                ? error.message
                : "Unable to load discovery results. Try again.",
          });
      });

    return () => controller.abort();
  }, [apiQuery, resultKey]);

  function navigate(
    updates: Record<string, string | string[] | null>,
    resetPage = true,
  ) {
    const next = new URLSearchParams(params.toString());

    if (resetPage) next.delete("page");

    for (const [key, value] of Object.entries(updates)) {
      next.delete(key);

      if (Array.isArray(value)) value.forEach((item) => next.append(key, item));
      else if (value) next.set(key, value);
    }

    router.push(`${pathname}?${next}`, { scroll: false });
  }

  function applyFilters(nextLanguage: string[], nextTags: string[]) {
    navigate({ language: nextLanguage, tags: nextTags });
    setMobileFilters(false);
  }

  const data = current?.data;
  const filterCount = tags.length + language.length;
  const hasUsers = Boolean(query) && (scope === "all" || usersOnly);
  const filterKey = `${language}:${tags.join(",")}`;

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
          <aside aria-label="Discovery filters" className="hidden md:block">
            <Filters language={language} tags={tags} onApply={applyFilters} />
          </aside>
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
              <h2 className="hidden text-xl font-semibold md:block">
                {hasUsers ? "Users" : "Playgrounds"}
              </h2>
              <Button
                variant="outline"
                className="md:hidden"
                onClick={() => setMobileFilters(true)}
              >
                Filters{filterCount ? ` (${filterCount})` : ""}
              </Button>
              {hasUsers && Boolean(data?.users.totalElements) && (
                <Button
                  className="hidden md:inline-flex"
                  onClick={() => navigate({ scope: "users" })}
                >
                  View all users
                </Button>
              )}
              <label className="ml-auto flex items-center gap-2 text-sm">
                Sort
                <Select
                  aria-label="Sort playgrounds"
                  value={sort}
                  onValueChange={(value) => navigate({ sort: value })}
                >
                  {query && (
                    <SelectItem value="relevance">Relevance</SelectItem>
                  )}
                  <SelectItem value="published">Recently Published</SelectItem>
                  <SelectItem value="updated">Recently Updated</SelectItem>
                </Select>
              </label>
            </div>
          )}
          {!usersOnly && filterCount > 0 && (
            <div
              aria-label="Active filters"
              className="mb-6 flex flex-wrap items-center gap-2"
            >
              {language.map((key) => (
                <Button
                  key={key}
                  variant="outline"
                  onClick={() =>
                    applyFilters(
                      language.filter((item) => item !== key),
                      tags,
                    )
                  }
                  aria-label={`Remove ${languages?.find((item) => item.key === key)?.name ?? key} filter`}
                >
                  {languages?.find((item) => item.key === key)?.name ?? key} ×
                </Button>
              ))}
              {tags.map((tag) => (
                <Button
                  key={tag}
                  variant="outline"
                  onClick={() =>
                    applyFilters(
                      language,
                      tags.filter((value) => value !== tag),
                    )
                  }
                  aria-label={`Remove ${tag} filter`}
                >
                  {tag} ×
                </Button>
              ))}
              <Button variant="ghost" onClick={() => applyFilters([], [])}>
                Clear all
              </Button>
            </div>
          )}
          {invalidLanguages.length ? (
            <div role="alert">
              <p>Some selected language filters are unavailable.</p>
              <Button
                onClick={() =>
                  applyFilters(
                    language.filter((key) => !invalidLanguages.includes(key)),
                    tags,
                  )
                }
              >
                Remove language filter
              </Button>
            </div>
          ) : languageError ? (
            <div role="alert">
              <p>Unable to load languages.</p>
              <Button onClick={retryLanguages}>Retry languages</Button>
            </div>
          ) : !languages || !current ? (
            <DiscoverySkeleton hasUsers={hasUsers} usersOnly={usersOnly} />
          ) : current.error ? (
            <div role="alert" className="rounded-md border border-border p-6">
              <p>{current.error}</p>
              <Button
                className="mt-4"
                onClick={() => setRetry((value) => value + 1)}
              >
                Retry
              </Button>
            </div>
          ) : (
            data && (
              <motion.div
                key={resultKey}
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: reduceMotion ? 0 : 0.15 }}
              >
                {hasUsers && (
                  <section aria-label="Users" className="mb-10">
                    <div
                      className={`mb-4 flex items-center justify-between gap-3 ${usersOnly ? "" : "md:hidden"}`}
                    >
                      <h2 className="text-xl font-semibold">Users</h2>
                      {!usersOnly && data.users.totalElements > 0 && (
                        <Button onClick={() => navigate({ scope: "users" })}>
                          View all users
                        </Button>
                      )}
                    </div>
                    {data.users.items.length ? (
                      <div className="grid gap-4 lg:grid-cols-2">
                        {data.users.items.map((person) => (
                          <article
                            key={person.username}
                            className="relative rounded-md border border-border bg-card p-4 text-card-foreground transition-colors duration-150 hover:bg-card/85 has-[:focus-visible]:bg-card/85 motion-reduce:transition-none"
                          >
                            <Link
                              href={`/users/${encodeURIComponent(person.username)}`}
                              aria-label={`Open @${person.username}'s profile`}
                              className="absolute inset-0 z-10 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
                            />
                            <div className="pointer-events-none flex items-center gap-3">
                              <span className="block shrink-0">
                                <ProfileAvatar
                                  size="small"
                                  username={person.username}
                                  imageUrl={person.avatar_url}
                                  isOwner={currentUsername === person.username}
                                />
                              </span>
                              <span className="min-w-0 break-all">
                                <span className="pointer-events-auto relative z-20 block cursor-text font-medium select-text">
                                  {person.display_name || person.username}
                                </span>
                                <span className="pointer-events-auto relative z-20 cursor-text text-sm text-muted-foreground select-text">
                                  @{person.username}
                                </span>
                              </span>
                            </div>
                            {person.bio && (
                              <p className="pointer-events-none mt-3 line-clamp-2 text-sm wrap-anywhere whitespace-pre-wrap">
                                <span className="pointer-events-auto relative z-20 cursor-text select-text">
                                  {person.bio}
                                </span>
                              </p>
                            )}
                            <p className="pointer-events-none mt-3 text-xs text-muted-foreground">
                              <span className="pointer-events-auto relative z-20 cursor-text select-text">
                                {person.published_playground_count} published
                                playground
                                {person.published_playground_count === 1
                                  ? ""
                                  : "s"}
                              </span>
                            </p>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div>
                        <p className="text-sm text-muted-foreground">
                          No users found.
                        </p>
                        {usersOnly && (
                          <LinkButton href="/browse" className="mt-4">
                            Browse playgrounds
                          </LinkButton>
                        )}
                      </div>
                    )}
                    {usersOnly && (
                      <Pagination
                        data={data.users}
                        label="Users"
                        onPage={(page) =>
                          navigate({ page: String(page) }, false)
                        }
                        onSize={(size) => navigate({ size: String(size) })}
                      />
                    )}
                  </section>
                )}
                {!usersOnly && (
                  <section aria-label="Playgrounds">
                    <h2
                      className={
                        hasUsers
                          ? "mb-4 text-xl font-semibold"
                          : "mb-4 text-xl font-semibold md:hidden"
                      }
                    >
                      Playgrounds
                    </h2>
                    {data.playgrounds.items.length ? (
                      <div className="grid gap-5 lg:grid-cols-2">
                        {data.playgrounds.items.map((playground) => (
                          <div
                            key={playground.id}
                            className="flex min-w-0 flex-col [&>article]:grow"
                          >
                            <PlaygroundCard
                              playground={playground}
                              publicView
                              canManage={
                                currentUsername === playground.author.username
                              }
                              author={playground.author}
                              dateLabel={
                                sort === "updated" ? "Updated" : "Published"
                              }
                              dateValue={
                                sort === "updated"
                                  ? playground.updated_at
                                  : playground.published_at
                              }
                              onChange={() => setRetry((value) => value + 1)}
                              onTagClick={(tag) =>
                                applyFilters(language, [
                                  ...new Set([...tags, tag]),
                                ])
                              }
                            />
                            {playground.match && (
                              <p className="mt-2 text-xs wrap-anywhere text-muted-foreground">
                                <span className="font-medium">
                                  Found in {playground.match.field}:{" "}
                                </span>
                                <Highlight
                                  text={playground.match.text}
                                  query={query}
                                />
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div>
                        <p className="text-sm text-muted-foreground">
                          No playgrounds found.
                        </p>
                        <div className="mt-4 flex flex-wrap gap-3">
                          {filterCount > 0 && (
                            <Button
                              variant="outline"
                              onClick={() => applyFilters([], [])}
                            >
                              Clear filters
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                    <Pagination
                      data={data.playgrounds}
                      label="Playground"
                      onPage={(page) => navigate({ page: String(page) }, false)}
                      onSize={(size) => navigate({ size: String(size) })}
                    />
                  </section>
                )}
              </motion.div>
            )
          )}
        </div>
      </div>
      <AnimatePresence>
        {mobileFilters && (
          <Dialog title="Filters" onDismiss={() => setMobileFilters(false)}>
            <Filters
              key={filterKey}
              language={language}
              tags={tags}
              mobile
              onApply={applyFilters}
            />
          </Dialog>
        )}
      </AnimatePresence>
    </div>
  );
}
