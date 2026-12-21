import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  buildFinancialDashboardSummary,
  type FinancialDashboardSummary,
  type RawDashboardTransactionRow,
} from "@/lib/finance/summary";

export interface WorkspaceDashboardResult {
  summary: FinancialDashboardSummary | null;
  systemCategoryCount: number;
  error: string | null;
}

/**
 * Fetches all workspace transactions and system category count in parallel
 * under RLS and computes totals, monthly series, category breakdown, and recent items.
 */
export const getWorkspaceDashboardData = cache(
  async (workspaceId: string): Promise<WorkspaceDashboardResult> => {
    const supabase = await createClient();

    const [txRes, catCountRes] = await Promise.all([
      supabase
        .from("transactions")
        .select(
          "id, type, amount, currency, description, merchant, transaction_date, payment_method, category:categories(id, name, color, icon)"
        )
        .eq("workspace_id", workspaceId)
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("categories")
        .select("id", { count: "exact", head: true })
        .eq("is_system", true),
    ]);

    if (txRes.error) {
      return {
        summary: null,
        systemCategoryCount: catCountRes.count ?? 0,
        error: "Unable to load financial transactions right now. Please try again.",
      };
    }

    const rows = (txRes.data ?? []) as unknown as RawDashboardTransactionRow[];
    return {
      summary: buildFinancialDashboardSummary(rows),
      systemCategoryCount: catCountRes.count ?? 0,
      error: null,
    };
  }
);
