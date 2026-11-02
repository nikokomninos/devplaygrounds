"use client";

import { Show } from "@clerk/nextjs";
import MobileNavEntry from "./MobileNavEntry";
import TopNavEntry from "./TopNavEntry";

interface DashboardLinkProps {
  mobile?: boolean;
}

export default function DashboardLink({ mobile = false }: DashboardLinkProps) {
  const Entry = mobile ? MobileNavEntry : TopNavEntry;
  return (
    <Show when="signed-in">
      <Entry href="/dashboard">Dashboard</Entry>
    </Show>
  );
}
