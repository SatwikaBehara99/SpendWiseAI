import { createClient } from "@/lib/supabase/server";
import {
  computeBudgetProgressList,
  getMonthDateBounds,
  type BudgetExpenseTxInput,
  type BudgetItemProgress,
  type BudgetRowInput,
} from "./budgets-math";

export * from "./budgets-math";

export async function getWorkspaceBudgetsData(
  workspaceId: string,
  monthPrefix: string
) {
  const supabase = await createClient();
  const { monthDate, nextMonthDate } = getMonthDateBounds(monthPrefix);

  const [budgetsRes, txRes] = await Promise.all([
    supabase
      .from("budgets")
      .select(
        "id, category_id, month, limit_amount, alert_threshold_pct, category:categories(id, name, color)"
      )
      .eq("workspace_id", workspaceId)
      .eq("month", monthDate),
    supabase
      .from("transactions")
      .select("category_id, amount")
      .eq("workspace_id", workspaceId)
      .eq("type", "expense")
      .gte("transaction_date", monthDate)
      .lt("transaction_date", nextMonthDate),
  ]);

  if (budgetsRes.error || txRes.error) {
    return {
      overallBudget: null,
      categoryBudgets: [] as BudgetItemProgress[],
      totalMonthlySpent: 0,
      error: "Unable to load budgets right now.",
    };
  }

  const computed = computeBudgetProgressList(
    (budgetsRes.data ?? []) as unknown as BudgetRowInput[],
    (txRes.data ?? []) as BudgetExpenseTxInput[]
  );

  return {
    ...computed,
    error: null,
  };
}
