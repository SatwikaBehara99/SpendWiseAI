import { createClient } from "@/lib/supabase/server";
import {
  getLocalMonthKey,
  localCalendarAsUtcDate,
  type RawDashboardTransactionRow,
} from "@/lib/finance/summary";
import {
  buildAnalyticsData,
  getAnalyticsStartDate,
  normalizeAnalyticsRange,
  type AnalyticsCustomDateRange,
  type AnalyticsSummary,
} from "./analytics-math";

export * from "./analytics-math";

const ANALYTICS_BATCH_SIZE = 1000;
const ANALYTICS_MAX_BATCHES = 20;

export async function getWorkspaceAnalyticsData(
  workspaceId: string,
  rangeInput?: string | null,
  customRange?: AnalyticsCustomDateRange
): Promise<{
  summary: AnalyticsSummary | null;
  error: string | null;
}> {
  const supabase = await createClient();
  const range = normalizeAnalyticsRange(rangeInput);
  const customFrom = customRange?.from?.trim() || null;
  const customTo = customRange?.to?.trim() || null;
  const refDate = localCalendarAsUtcDate();
  const currentMonthDate = `${getLocalMonthKey()}-01`;
  const overallBudgetPromise = supabase
    .from("budgets")
    .select("limit_amount")
    .eq("workspace_id", workspaceId)
    .eq("month", currentMonthDate)
    .is("category_id", null)
    .maybeSingle();

  // Fetch back to whichever is earlier between range start and previous month
  // so Current vs Previous Month comparison always has accurate data.
  const rangeFrom = customFrom ?? getAnalyticsStartDate(range, refDate);
  const prevMonthStart = new Date(
    Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth() - 1, 1)
  )
    .toISOString()
    .slice(0, 10);
  const fetchFromDate =
    rangeFrom && rangeFrom > prevMonthStart ? prevMonthStart : rangeFrom;

  const rows: RawDashboardTransactionRow[] = [];
  for (let batch = 0; batch < ANALYTICS_MAX_BATCHES; batch += 1) {
    const offset = batch * ANALYTICS_BATCH_SIZE;
    const to = offset + ANALYTICS_BATCH_SIZE - 1;
    let query = supabase
      .from("transactions")
      .select(
        "id, type, amount, currency, description, merchant, transaction_date, payment_method, category:categories(id, name, color, icon)"
      )
      .eq("workspace_id", workspaceId)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, to);

    if (fetchFromDate && !customFrom) {
      query = query.gte("transaction_date", fetchFromDate);
    }

    const { data, error } = await query;
    if (error) {
      return {
        summary: null,
        error: "Unable to load workspace analytics right now.",
      };
    }

    const chunk = (data ?? []) as unknown as RawDashboardTransactionRow[];
    rows.push(...chunk);
    if (chunk.length < ANALYTICS_BATCH_SIZE) {
      break;
    }
  }

  const overallBudgetRes = await overallBudgetPromise;

  return {
    summary: buildAnalyticsData(
      rows,
      range,
      refDate,
      {
        from: customFrom,
        to: customTo,
      },
      overallBudgetRes.data?.limit_amount ?? null
    ),
    error: null,
  };
}
