import { createClient } from "@/lib/supabase/server";
import type { RawDashboardTransactionRow } from "@/lib/finance/summary";
import {
  buildAnalyticsData,
  getAnalyticsStartDate,
  normalizeAnalyticsRange,
  type AnalyticsSummary,
} from "./analytics-math";

export * from "./analytics-math";

export async function getWorkspaceAnalyticsData(
  workspaceId: string,
  rangeInput?: string | null
): Promise<{
  summary: AnalyticsSummary | null;
  error: string | null;
}> {
  const supabase = await createClient();
  const range = normalizeAnalyticsRange(rangeInput);
  const fromDate = getAnalyticsStartDate(range);

  let query = supabase
    .from("transactions")
    .select(
      "id, type, amount, currency, description, merchant, transaction_date, payment_method, category:categories(id, name, color, icon)"
    )
    .eq("workspace_id", workspaceId)
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (fromDate) {
    query = query.gte("transaction_date", fromDate);
  }

  const { data, error } = await query;

  if (error) {
    return {
      summary: null,
      error: "Unable to load workspace analytics right now.",
    };
  }

  const rows = (data ?? []) as unknown as RawDashboardTransactionRow[];
  return {
    summary: buildAnalyticsData(rows, range),
    error: null,
  };
}
