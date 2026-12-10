import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { AppShell } from "@/components/layout/app-shell";

function AppShellSkeleton() {
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[264px_1fr]">
      <div className="hidden border-r border-border/70 bg-card/50 p-4 lg:block">
        <div className="h-9 w-36 animate-pulse rounded-lg bg-muted" />
        <div className="mt-6 h-20 animate-pulse rounded-xl bg-muted" />
        <div className="mt-6 space-y-2">
          <div className="h-9 animate-pulse rounded-lg bg-muted" />
          <div className="h-9 animate-pulse rounded-lg bg-muted" />
          <div className="h-9 animate-pulse rounded-lg bg-muted" />
        </div>
      </div>
      <div className="flex flex-col">
        <div className="h-16 border-b border-border/70 px-6" />
        <div className="p-6">
          <div className="h-8 w-56 animate-pulse rounded bg-muted" />
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="h-28 animate-pulse rounded-xl bg-muted" />
            <div className="h-28 animate-pulse rounded-xl bg-muted" />
            <div className="h-28 animate-pulse rounded-xl bg-muted" />
            <div className="h-28 animate-pulse rounded-xl bg-muted" />
          </div>
        </div>
      </div>
    </div>
  );
}

async function AuthenticatedShellGate({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const context = await getAuthenticatedWorkspaceContext();

  if (!context) {
    redirect("/login");
  }

  return (
    <AppShell
      userEmail={context.user.email ?? context.profile?.email ?? ""}
      profile={context.profile}
      workspaces={context.workspaces}
      activeWorkspace={context.activeWorkspace}
    >
      {children}
    </AppShell>
  );
}

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AuthenticatedShellGate>{children}</AuthenticatedShellGate>
    </Suspense>
  );
}
