import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { getWorkspaceSettingsData } from "@/lib/finance/settings";
import { SettingsWorkspace } from "@/components/features/settings/settings-workspace";

export const metadata: Metadata = {
  title: "Family & Settings — SpendWise AI",
};

type SearchParamsRecord = Record<string, string | string[] | undefined>;

function SettingsSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="h-8 w-64 animate-pulse rounded bg-muted" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-56 animate-pulse rounded-xl bg-muted" />
        <div className="h-56 animate-pulse rounded-xl bg-muted" />
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}

async function SettingsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<SearchParamsRecord>;
}) {
  const [context, rawSearchParams] = await Promise.all([
    getAuthenticatedWorkspaceContext(),
    searchParamsPromise,
  ]);

  if (!context) {
    redirect("/login");
  }

  const userEmail = context.user.email ?? context.profile?.email ?? "";
  const canViewSent =
    context.activeWorkspace?.type === "family" &&
    (context.activeWorkspace.role === "owner" ||
      context.activeWorkspace.role === "admin");

  const settingsData = context.activeWorkspace
    ? await getWorkspaceSettingsData(
        context.activeWorkspace.id,
        userEmail,
        Boolean(canViewSent)
      )
    : {
        members: [],
        sentInvitations: [],
        incomingInvitations: [],
        error: null,
      };

  const rawInvite = rawSearchParams.invite;
  const inviteToken = Array.isArray(rawInvite) ? rawInvite[0] : rawInvite;

  return (
    <SettingsWorkspace
      key={context.activeWorkspace?.id ?? "none"}
      userId={context.user.id}
      userEmail={userEmail}
      profile={context.profile}
      workspaces={context.workspaces}
      activeWorkspace={context.activeWorkspace}
      settingsData={settingsData}
      initialInviteToken={inviteToken ?? ""}
    />
  );
}

export default function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
