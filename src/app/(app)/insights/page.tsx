import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { resolveWorkspaceCurrency } from "@/lib/utils";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { createClient } from "@/lib/supabase/server";
import { isGeminiApiConfigured } from "@/lib/gemini/insights";
import type { AiInsightRow } from "@/types/database";
import { InsightsWorkspace } from "@/components/features/insights/insights-workspace";

export const metadata: Metadata = {
  title: "AI Spending Insights — SpendWise AI",
};

function InsightsSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="h-8 w-56 animate-pulse rounded bg-muted" />
      <div className="h-48 animate-pulse rounded-xl bg-muted" />
      <div className="h-48 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}

async function InsightsContent() {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context) redirect("/login");
  if (!context.activeWorkspace) redirect("/settings");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_insights")
    .select("*")
    .eq("workspace_id", context.activeWorkspace.id)
    .order("created_at", { ascending: false })
    .limit(20);

  const currency = resolveWorkspaceCurrency(
    context.activeWorkspace.currency,
    context.profile?.default_currency
  );

  return (
    <InsightsWorkspace
      initialInsights={(data ?? []) as AiInsightRow[]}
      currency={currency}
      workspaceName={context.activeWorkspace.name}
      workspaceRole={context.activeWorkspace.role}
      currentUserId={context.user.id}
      geminiConfigured={isGeminiApiConfigured()}
      loadError={error ? "Unable to load saved AI insights." : null}
    />
  );
}

export default function InsightsPage() {
  return (
    <Suspense fallback={<InsightsSkeleton />}>
      <InsightsContent />
    </Suspense>
  );
}
