"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@iconify/react/offline";
import searchIcon from "@iconify-icons/tabler/search";
import { AnimatePresence } from "motion/react";
import Dialog from "@/components/Common/Dialog";
import { useNavigationGuard } from "@/components/Common/NavigationGuard";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";

/** Keeps submitted navigation search synchronized with the current search URL. */
export default function NavigationSearch() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const { confirmNavigation } = useNavigationGuard();
  const [mobileOpen, setMobileOpen] = useState(false);
  const searching = pathname === "/search";
  const query = searching ? (params.get("q") ?? "") : "";
  const selected = searching ? (params.get("scope") ?? "all") : "all";
  const scope = ["all", "title", "tags", "users"].includes(selected)
    ? selected
    : "all";

  async function search(form: HTMLFormElement) {
    const data = new FormData(form);
    const q = String(data.get("q") ?? "").trim();
    const next = new URLSearchParams(searching ? params.toString() : "");
    next.set("q", q);
    next.set("scope", String(data.get("scope") ?? "all"));
    next.delete("page");
    setMobileOpen(false);
    if (!(await confirmNavigation())) return;

    const destination = q ? `/search?${next}` : "/browse";

    if (/^\/playgrounds\/(?:new|[^/]+\/edit)\/?$/.test(pathname)) {
      location.assign(destination);
    } else {
      router.push(destination);
    }
  }

  function form() {
    return (
      <form
        key={`${pathname}?${params}`}
        role="search"
        aria-label="Public search"
        onSubmit={(event) => {
          event.preventDefault();
          search(event.currentTarget);
        }}
        className="flex w-full min-w-0 items-center rounded-full border border-input bg-background px-3 text-foreground transition-shadow duration-150 focus-within:ring-2 focus-within:ring-ring motion-reduce:transition-none"
      >
        <input
          name="q"
          aria-label="Search playgrounds and users"
          placeholder="Search playgrounds and users"
          defaultValue={query}
          className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
        <NativeSelect
          name="scope"
          aria-label="Search scope"
          defaultValue={scope}
          className="h-6 max-w-20 pointer-coarse:h-8"
        >
          <option value="all">All</option>
          <option value="title">Title</option>
          <option value="tags">Tags</option>
          <option value="users">Users</option>
        </NativeSelect>
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          aria-label="Submit search"
          className="ml-2 h-7 w-7 rounded-full [&_svg]:size-3.5"
        >
          <Icon icon={searchIcon} width={14} aria-hidden="true" />
        </Button>
      </form>
    );
  }

  return (
    <>
      <div className="mx-auto hidden w-full max-w-md md:block">{form()}</div>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Open search"
        className="size-11 md:hidden [&_svg]:size-5"
        onClick={() => setMobileOpen(true)}
      >
        <Icon icon={searchIcon} width={20} aria-hidden="true" />
      </Button>
      <AnimatePresence>
        {mobileOpen && (
          <Dialog title="Search" onDismiss={() => setMobileOpen(false)}>
            {form()}
          </Dialog>
        )}
      </AnimatePresence>
    </>
  );
}
