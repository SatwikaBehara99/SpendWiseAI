import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  buildFinancialDashboardSummary,
  getLocalMonthKey,
  localCalendarAsUtcDate,
  type FinancialDashboardSummary,
  type RawDashboardTransactionRow,
} from "@/lib/finance/summary";

export interface WorkspaceDashboardResult {
  summary: FinancialDashboardSummary | null;
  systemCategoryCount: number;
  error: string | null;
}

const TX_BATCH_SIZE = 1000;
const TX_MAX_BATCHES = 20;

async function fetchAllDashboardTransactions(
  workspaceId: string
): Promise<{ rows: RawDashboardTransactionRow[]; error: string | null }> {
  const supabase = await createClient();
  const rows: RawDashboardTransactionRow[] = [];

  for (let batch = 0; batch < TX_MAX_BATCHES; batch += 1) {
    const from = batch * TX_BATCH_SIZE;
    const to = from + TX_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from("transactions")
      .select(
        "id, type, amount, currency, description, merchant, transaction_date, payment_method, category:categories(id, name, color, icon)"
      )
      .eq("workspace_id", workspaceId)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      return {
        rows: [],
        error: "Unable to load financial transactions right now. Please try again.",
      };
    }

    const chunk = (data ?? []) as unknown as RawDashboardTransactionRow[];
    rows.push(...chunk);
    if (chunk.length < TX_BATCH_SIZE) {
      break;
    }
  }

  return { rows, error: null };
}

/**
 * Fetches all workspace transactions (paged past PostgREST's 1,000-row cap)
 * and system category count in parallel under RLS.
 */
export const getWorkspaceDashboardData = cache(
  async (workspaceId: string): Promise<WorkspaceDashboardResult> => {
    const supabase = await createClient();
    const refDate = localCalendarAsUtcDate();
    const currentMonthDate = `${getLocalMonthKey()}-01`;

    const [txRes, catCountRes, overallBudgetRes] = await Promise.all([
      fetchAllDashboardTransactions(workspaceId),
      supabase
        .from("categories")
        .select("id", { count: "exact", head: true })
        .eq("is_system", true),
      supabase
        .from("budgets")
        .select("limit_amount")
        .eq("workspace_id", workspaceId)
        .eq("month", currentMonthDate)
        .is("category_id", null)
        .maybeSingle(),
    ]);

    if (txRes.error) {
      return {
        summary: null,
        systemCategoryCount: catCountRes.count ?? 0,
        error: txRes.error,
      };
    }

    return {
      summary: buildFinancialDashboardSummary(
        txRes.rows,
        refDate,
        overallBudgetRes.data?.limit_amount ?? null
      ),
      systemCategoryCount: catCountRes.count ?? 0,
      error: null,
    };
  }
);
