import { createClient } from "@/lib/supabase/server";
import {
  computeBudgetProgressList,
  getMonthDateBounds,
  type BudgetExpenseTxInput,
  type BudgetItemProgress,
  type BudgetRowInput,
} from "./budgets-math";

export * from "./budgets-math";

const BUDGET_TX_BATCH_SIZE = 1000;
const BUDGET_TX_MAX_BATCHES = 20;

export async function getWorkspaceBudgetsData(
  workspaceId: string,
  monthPrefix: string
) {
  const supabase = await createClient();
  const { monthDate, nextMonthDate } = getMonthDateBounds(monthPrefix);

  const budgetsPromise = supabase
    .from("budgets")
    .select(
      "id, category_id, month, limit_amount, alert_threshold_pct, category:categories(id, name, color)"
    )
    .eq("workspace_id", workspaceId)
    .eq("month", monthDate);

  const txRows: BudgetExpenseTxInput[] = [];
  let txError: unknown = null;
  for (let batch = 0; batch < BUDGET_TX_MAX_BATCHES; batch += 1) {
    const from = batch * BUDGET_TX_BATCH_SIZE;
    const to = from + BUDGET_TX_BATCH_SIZE - 1;
    const txRes = await supabase
      .from("transactions")
      .select("category_id, amount")
      .eq("workspace_id", workspaceId)
      .eq("type", "expense")
      .gte("transaction_date", monthDate)
      .lt("transaction_date", nextMonthDate)
      .order("transaction_date", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (txRes.error) {
      txError = txRes.error;
      break;
    }
    const chunk = (txRes.data ?? []) as BudgetExpenseTxInput[];
    txRows.push(...chunk);
    if (chunk.length < BUDGET_TX_BATCH_SIZE) {
      break;
    }
  }

  const budgetsRes = await budgetsPromise;

  if (budgetsRes.error || txError) {
    return {
      overallBudget: null,
      categoryBudgets: [] as BudgetItemProgress[],
      totalMonthlySpent: 0,
      error: "Unable to load budgets right now.",
    };
  }

  const computed = computeBudgetProgressList(
    (budgetsRes.data ?? []) as unknown as BudgetRowInput[],
    txRows
  );

  return {
    ...computed,
    error: null,
  };
}
