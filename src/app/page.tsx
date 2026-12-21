import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import Link from "next/link";
import {
  ArrowRight,
  Lock,
  PieChart,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { hasSupabaseAuthCookie } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";
import { BrandLogo } from "@/components/layout/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

async function HeaderAuthActions() {
  await connection();
  const cookieStore = await cookies();
  let user = null;

  if (hasSupabaseAuthCookie(cookieStore.getAll())) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    user = data.user;
  }

  if (user) {
    return (
      <Link
        href="/dashboard"
        className={buttonVariants({
          size: "sm",
          className:
            "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400",
        })}
      >
        Open Dashboard
        <ArrowRight className="size-4" />
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link
        href="/login"
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        Sign in
      </Link>
      <Link
        href="/signup"
        className={buttonVariants({
          size: "sm",
          className:
            "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400",
        })}
      >
        Get started
      </Link>
    </div>
  );
}

function HeaderAuthFallback() {
  return <div className="h-8 w-36 animate-pulse rounded-lg bg-muted" />;
}

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-slate-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo />
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Suspense fallback={<HeaderAuthFallback />}>
              <HeaderAuthActions />
            </Suspense>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <Badge
              variant="secondary"
              className="mb-4 bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
            >
              Personal &amp; Family Finance Intelligence
            </Badge>
            <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
              Master household cashflow without compromising privacy.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
              SpendWise AI combines personal and shared family workspaces, budget tracking, recurring bills, and server-side Gemini spending insights—secured end-to-end with PostgreSQL Row-Level Security.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/signup"
                className={buttonVariants({
                  size: "lg",
                  className:
                    "h-11 w-full bg-emerald-600 px-6 text-white hover:bg-emerald-700 sm:w-auto dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400",
                })}
              >
                Create free workspace
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/login"
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className: "h-11 w-full px-6 sm:w-auto",
                })}
              >
                Sign in to account
              </Link>
            </div>
          </div>

          <div className="mt-16 grid gap-6 md:grid-cols-3">
            <Card className="border-border/70">
              <CardHeader>
                <Users className="mb-1 size-6 text-emerald-600 dark:text-emerald-400" />
                <CardTitle>Individual &amp; Family Spaces</CardTitle>
                <CardDescription>
                  Start with an automatic Personal Finance workspace and collaborate in role-based family households.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Owner, admin, member, and viewer permissions enforced in PostgreSQL.
              </CardContent>
            </Card>

            <Card className="border-border/70">
              <CardHeader>
                <PieChart className="mb-1 size-6 text-emerald-600 dark:text-emerald-400" />
                <CardTitle>Budgets, Bills &amp; Receipts</CardTitle>
                <CardDescription>
                  Track income, expenses, monthly category limits, subscriptions, and private receipt uploads in one ledger.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Built on Supabase PostgreSQL, private Storage buckets, and Recharts.
              </CardContent>
            </Card>

            <Card className="border-border/70">
              <CardHeader>
                <Sparkles className="mb-1 size-6 text-emerald-600 dark:text-emerald-400" />
                <CardTitle>Server-Side Gemini Insights</CardTitle>
                <CardDescription>
                  Generate actionable savings recommendations without ever exposing API keys or raw secrets to the browser.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Lock className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Strictly server-side AI orchestration</span>
              </CardContent>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60 py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <span>SpendWise AI · Personal &amp; Family Finance Management</span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            Supabase Auth + PostgreSQL RLS
          </span>
        </div>
      </footer>
    </div>
  );
}
