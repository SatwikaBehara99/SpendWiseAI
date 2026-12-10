"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { AiInsightRow } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface InsightsWorkspaceProps {
  initialInsights: AiInsightRow[];
  currency: string;
  workspaceName: string;
  workspaceRole: "owner" | "admin" | "member" | "viewer";
  currentUserId: string;
  geminiConfigured: boolean;
  loadError: string | null;
}

const PRIORITY_STYLE: Record<
  "high" | "medium" | "low",
  string
> = {
  high: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  medium:
    "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  low: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

export function InsightsWorkspace({
  initialInsights,
  currency,
  workspaceName,
  workspaceRole,
  currentUserId,
  geminiConfigured,
  loadError,
}: InsightsWorkspaceProps) {
  const router = useRouter();
  const [insights, setInsights] = React.useState<AiInsightRow[]>(initialInsights);
  const [periodDays, setPeriodDays] = React.useState<30 | 60 | 90>(30);
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(
    loadError
  );
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  const canGenerate = workspaceRole !== "viewer";
  const canDeleteAny = workspaceRole === "owner" || workspaceRole === "admin";

  async function handleGenerate() {
    setIsGenerating(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ periodDays }),
      });

      const payload = (await response.json()) as {
        insight?: AiInsightRow;
        error?: string;
      };

      if (!response.ok || !payload.insight) {
        setErrorMessage(
          payload.error ?? "Unable to generate AI insights right now."
        );
        return;
      }

      setInsights((prev) => [payload.insight!, ...prev]);
      setSuccessMessage("New spending insights generated and saved.");
      router.refresh();
    } catch {
      setErrorMessage("Network error while requesting AI spending insights.");
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleDelete(insightId: string) {
    setDeletingId(insightId);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch(
        `/api/ai/insights?id=${encodeURIComponent(insightId)}`,
        { method: "DELETE" }
      );
      const payload = (await response.json()) as {
        success?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.success) {
        setErrorMessage(payload.error ?? "Unable to remove saved insight.");
        return;
      }

      setInsights((prev) => prev.filter((item) => item.id !== insightId));
      setSuccessMessage("Saved insight removed.");
      router.refresh();
    } catch {
      setErrorMessage("Network error while deleting saved insight.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            AI Spending Insights
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Server-side Google Gemini analysis of spending habits and savings opportunities for{" "}
            <span className="font-medium text-foreground">{workspaceName}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1">
            {([30, 60, 90] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setPeriodDays(days)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  periodDays === days
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Last {days}d
              </button>
            ))}
          </div>

          <Button
            type="button"
            disabled={!canGenerate || !geminiConfigured || isGenerating}
            onClick={handleGenerate}
            className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            {isGenerating ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Sparkles className="size-4" />
                Generate AI Insights
              </>
            )}
          </Button>
        </div>
      </div>

      {!geminiConfigured && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
          <KeyRound className="mt-0.5 size-4 shrink-0" />
          <div className="space-y-1">
            <p className="font-medium">Gemini API key required locally</p>
            <p className="text-xs leading-relaxed opacity-90">
              AI generation runs strictly server-side using{" "}
              <code className="rounded bg-amber-500/15 px-1 py-0.5 font-mono text-[11px]">
                GEMINI_API_KEY
              </code>
              . Add your Google Gemini API key to{" "}
              <code className="rounded bg-amber-500/15 px-1 py-0.5 font-mono text-[11px]">
                .env.local
              </code>{" "}
              and restart the server to generate live recommendations.
            </p>
          </div>
        </div>
      )}

      {!canGenerate && (
        <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          You have <strong className="text-foreground">viewer</strong> permissions in this workspace. Ask an owner, admin, or member to generate new AI reports.
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>{errorMessage}</p>
        </div>
      )}

      {successMessage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <p>{successMessage}</p>
        </div>
      )}

      {insights.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Sparkles className="size-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold">
              No AI insight reports saved yet
            </h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Choose a 30-, 60-, or 90-day window above and generate a tailored breakdown of spending drivers, recurring commitments, and savings opportunities.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {insights.map((insight) => {
            const canDelete =
              canDeleteAny || insight.requested_by === currentUserId;
            const recs = Array.isArray(insight.recommendations)
              ? insight.recommendations
              : [];

            return (
              <Card key={insight.id}>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">
                        Period: {formatShortDate(insight.period_start)} –{" "}
                        {formatShortDate(insight.period_end)}
                      </CardTitle>
                      <Badge variant="outline" className="text-[11px]">
                        {insight.model}
                      </Badge>
                    </div>
                    <CardDescription>
                      Generated on {formatShortDate(insight.created_at)}
                    </CardDescription>
                  </div>

                  {canDelete && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={deletingId === insight.id}
                      onClick={() => handleDelete(insight.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      {deletingId === insight.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Trash2 className="size-4" />
                      )}
                      <span className="ml-1.5">Delete</span>
                    </Button>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="rounded-lg border border-border/70 bg-muted/30 p-3.5 text-sm leading-relaxed text-foreground">
                    {insight.summary}
                  </p>

                  {recs.length > 0 && (
                    <div className="grid gap-3 md:grid-cols-2">
                      {recs.map((rec, idx) => (
                        <div
                          key={`${insight.id}-rec-${idx}`}
                          className="flex flex-col justify-between gap-2 rounded-xl border border-border p-3.5"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-semibold leading-snug">
                                {rec.title}
                              </h3>
                              <Badge
                                variant="outline"
                                className={`shrink-0 capitalize text-[10px] ${
                                  PRIORITY_STYLE[rec.priority] ?? ""
                                }`}
                              >
                                {rec.priority}
                              </Badge>
                            </div>
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {rec.detail}
                            </p>
                          </div>

                          {typeof rec.potential_monthly_savings === "number" &&
                            rec.potential_monthly_savings > 0 && (
                              <p className="pt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                Est. monthly savings:{" "}
                                {formatCurrency(
                                  rec.potential_monthly_savings,
                                  currency
                                )}
                              </p>
                            )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
