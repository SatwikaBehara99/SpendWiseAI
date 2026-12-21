import { ShieldCheck, Sparkles, Users } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-emerald-950/20">
      <header className="flex h-16 items-center justify-between border-b border-border/60 bg-background/80 px-4 backdrop-blur-md sm:px-6 lg:px-8">
        <BrandLogo />
        <ThemeToggle />
      </header>

      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-12">
        <aside className="hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between border-r border-border/60 bg-muted/30 p-10 xl:p-14">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="size-3.5" />
              Row-Level Security Protected
            </div>

            <h1 className="text-3xl font-semibold tracking-tight text-foreground xl:text-4xl">
              Clarity for your personal and family finances.
            </h1>

            <p className="text-base leading-relaxed text-muted-foreground">
              Track income and expenses, enforce monthly budgets, monitor recurring bills, and unlock server-side Gemini insights inside isolated workspaces.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-card/80 p-4">
              <Users className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Personal &amp; Family Workspaces
                </p>
                <p className="text-xs text-muted-foreground">
                  Your private Personal Finance workspace is provisioned automatically at sign-up.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-card/80 p-4">
              <Sparkles className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Private by Design
                </p>
                <p className="text-xs text-muted-foreground">
                  PostgreSQL RLS and private receipt storage keep household data strictly scoped to authorized members.
                </p>
              </div>
            </div>
          </div>
        </aside>

        <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6 lg:col-span-7 lg:px-10">
          {children}
        </main>
      </div>
    </div>
  );
}
