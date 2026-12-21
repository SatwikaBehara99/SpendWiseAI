"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  LayoutDashboard,
  LogOut,
  Menu,
  PiggyBank,
  Settings,
  Sparkles,
  Tag,
  User,
  Wallet,
  X,
} from "lucide-react";
import { signOutAction } from "@/lib/auth/actions";
import { switchWorkspaceAction } from "@/lib/finance/workspace-actions";
import { cn, resolveWorkspaceCurrency } from "@/lib/utils";
import type { ProfileRow } from "@/types/database";
import type { ActiveWorkspace } from "@/types/finance";
import { BrandLogo } from "@/components/layout/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

interface AppShellProps {
  userEmail: string;
  profile: ProfileRow | null;
  workspaces: ActiveWorkspace[];
  activeWorkspace: ActiveWorkspace | null;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    enabled: true,
  },
  {
    label: "Transactions",
    href: "/transactions",
    icon: ArrowLeftRight,
    enabled: true,
  },
  {
    label: "Categories",
    href: "/categories",
    icon: Tag,
    enabled: true,
  },
  {
    label: "Monthly Budgets",
    href: "/budgets",
    icon: PiggyBank,
    enabled: true,
  },
  {
    label: "Bills & Subscriptions",
    href: "/bills",
    icon: CalendarClock,
    enabled: true,
  },
  {
    label: "Analytics",
    href: "/analytics",
    icon: BarChart3,
    enabled: true,
  },
  {
    label: "AI Insights",
    href: "/insights",
    icon: Sparkles,
    enabled: true,
  },
  {
    label: "Family & Settings",
    href: "/settings",
    icon: Settings,
    enabled: true,
  },
] as const;

export function AppShell({
  userEmail,
  profile,
  workspaces,
  activeWorkspace,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [isSwitching, startSwitching] = React.useTransition();

  function handleWorkspaceSwitch(nextId: string) {
    if (!nextId || nextId === activeWorkspace?.id) return;
    startSwitching(async () => {
      await switchWorkspaceAction(nextId);
      router.refresh();
    });
  }

  const displayName =
    profile?.full_name?.trim() || userEmail.split("@")[0] || "Account";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-y-auto p-4">
      <div className="space-y-5">
        <div className="flex items-center justify-between px-1">
          <BrandLogo href="/dashboard" />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="rounded-xl border border-border/80 bg-muted/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Workspace
            </span>
            {activeWorkspace && (
              <Badge variant="outline" className="capitalize text-[10px]">
                {activeWorkspace.type}
              </Badge>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <Wallet className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {workspaces.length > 1 ? (
              <select
                aria-label="Switch active workspace"
                value={activeWorkspace?.id ?? ""}
                disabled={isSwitching}
                onChange={(e) => handleWorkspaceSwitch(e.target.value)}
                className="h-8 w-full min-w-0 cursor-pointer rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60 dark:[color-scheme:dark] [&_option]:bg-popover [&_option]:text-popover-foreground"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.type})
                  </option>
                ))}
              </select>
            ) : (
              <span className="truncate text-sm font-medium text-foreground">
                {activeWorkspace?.name ?? "No workspace provisioned"}
              </span>
            )}
          </div>
          {activeWorkspace && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              Role: <span className="capitalize">{activeWorkspace.role}</span> ·{" "}
              {resolveWorkspaceCurrency(activeWorkspace.currency)}
            </p>
          )}
        </div>

        <nav aria-label="Primary navigation" className="space-y-1">
          {NAV_ITEMS.filter((item) => item.enabled).map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-emerald-600/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4">
        <Separator />
        <div className="flex items-center gap-2.5 px-1">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <User className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">
              {displayName}
            </p>
            <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
          </div>
        </div>

        <form action={signOutAction}>
          <Button
            type="submit"
            variant="outline"
            className="h-9 w-full cursor-pointer justify-start gap-2 text-muted-foreground hover:text-foreground"
          >
            <LogOut className="size-4" />
            Sign out
          </Button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="hidden border-r border-border/70 bg-card/50 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-border bg-card shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border/70 bg-background/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="cursor-pointer lg:hidden"
            >
              <Menu className="size-4" />
            </Button>
            <div className="lg:hidden">
              <BrandLogo href="/dashboard" />
            </div>
            <span className="hidden text-sm font-medium text-muted-foreground lg:inline">
              {activeWorkspace?.name ?? "Personal Workspace"}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <form action={signOutAction} className="hidden sm:block">
              <Button
                type="submit"
                variant="ghost"
                size="sm"
                className="cursor-pointer gap-1.5 text-muted-foreground hover:text-foreground"
              >
                <LogOut className="size-4" />
                <span>Sign out</span>
              </Button>
            </form>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
