import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import TopNavClient from "./TopNavClient";
import NavigationSearch from "./NavigationSearch";
import DashboardLink from "./DashboardLink";
import AuthControls from "./AuthControls";

async function DashboardNavigation({ mobile = false }: { mobile?: boolean }) {
  const { userId } = await auth();

  return <DashboardLink mobile={mobile} initialSignedIn={Boolean(userId)} />;
}

async function AccountNavigation({ mobile = false }: { mobile?: boolean }) {
  const { userId } = await auth();

  return <AuthControls mobile={mobile} initialSignedIn={Boolean(userId)} />;
}

export default function TopNav() {
  return (
    <TopNavClient
      search={
        <Suspense fallback={null}>
          <NavigationSearch />
        </Suspense>
      }
      dashboard={
        <Suspense fallback={<DashboardLink initialSignedIn={null} />}>
          <DashboardNavigation />
        </Suspense>
      }
      account={
        <Suspense fallback={<AuthControls initialSignedIn={null} />}>
          <AccountNavigation />
        </Suspense>
      }
      mobileDashboard={
        <Suspense fallback={<DashboardLink mobile initialSignedIn={null} />}>
          <DashboardNavigation mobile />
        </Suspense>
      }
      mobileAccount={
        <Suspense fallback={<AuthControls mobile initialSignedIn={null} />}>
          <AccountNavigation mobile />
        </Suspense>
      }
    />
  );
}
