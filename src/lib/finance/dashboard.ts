import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  buildFinancialDashboardSummary,
  type FinancialDashboardSummary,
  type RawDashboardTransactionRow,
} from "@/lib/finance/summary";

export interface WorkspaceDashboardResult {
  summary: FinancialDashboardSummary | null;
  error: string | null;
}

/**
 * Fetches all workspace transactions in a single RLS-protected query
 * and computes totals, monthly series, category breakdown, and recent items.
 */
export const getWorkspaceDashboardData = cache(
  async (workspaceId: string): Promise<WorkspaceDashboardResult> => {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("transactions")
      .select(
        "id, type, amount, currency, description, merchant, transaction_date, payment_method, category:categories(id, name, color, icon)"
      )
      .eq("workspace_id", workspaceId)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      return {
        summary: null,
        error: "Unable to load financial transactions right now. Please try again.",
      };
    }

    const rows = (data ?? []) as unknown as RawDashboardTransactionRow[];
    return {
      summary: buildFinancialDashboardSummary(rows),
      error: null,
    };
  }
);
