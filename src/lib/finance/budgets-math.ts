import { parseAmount } from "./summary";

export interface BudgetItemProgress {
  id: string;
  category_id: string | null;
  category_name: string;
  category_color: string;
  month: string;
  limit_amount: number;
  spent_amount: number;
  remaining_amount: number;
  utilization_pct: number;
  alert_threshold_pct: number;
  status: "healthy" | "warning" | "exceeded";
}

export interface BudgetRowInput {
  id: string;
  category_id: string | null;
  month: string;
  limit_amount: number | string;
  alert_threshold_pct: number;
  category:
    | { id: string; name: string; color: string }
    | { id: string; name: string; color: string }[]
    | null;
}

export interface BudgetExpenseTxInput {
  id?: string;
  category_id: string | null;
  amount: number | string;
  type?: "income" | "expense";
}

export function getMonthDateBounds(monthPrefix: string): {
  monthDate: string;
  nextMonthDate: string;
} {
  const [yStr, mStr] = monthPrefix.split("-");
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  const start = new Date(Date.UTC(year, monthIndex, 1));
  const next = new Date(Date.UTC(year, monthIndex + 1, 1));
  return {
    monthDate: start.toISOString().slice(0, 10),
    nextMonthDate: next.toISOString().slice(0, 10),
  };
}

export function computeBudgetProgressList(
  budgets: BudgetRowInput[],
  expenseTransactions: BudgetExpenseTxInput[]
): {
  overallBudget: BudgetItemProgress | null;
  categoryBudgets: BudgetItemProgress[];
  totalMonthlySpent: number;
} {
  let totalMonthlySpent = 0;
  const spentByCategory = new Map<string, number>();
  const seenIds = new Set<string>();

  for (const tx of expenseTransactions) {
    if (tx.id) {
      if (seenIds.has(tx.id)) continue;
      seenIds.add(tx.id);
    }
    if (tx.type && tx.type !== "expense") continue;
    const amt = parseAmount(tx.amount);
    if (amt <= 0) continue;
    totalMonthlySpent += amt;
    if (tx.category_id) {
      spentByCategory.set(
        tx.category_id,
        (spentByCategory.get(tx.category_id) ?? 0) + amt
      );
    }
  }

  totalMonthlySpent = Math.round(totalMonthlySpent * 100) / 100;

  let overallBudget: BudgetItemProgress | null = null;
  const categoryBudgets: BudgetItemProgress[] = [];

  for (const row of budgets) {
    const limit = parseAmount(row.limit_amount);
    const rawCat = Array.isArray(row.category)
      ? row.category[0] ?? null
      : row.category ?? null;
    const spent =
      row.category_id === null
        ? totalMonthlySpent
        : Math.round((spentByCategory.get(row.category_id) ?? 0) * 100) / 100;
    const utilizationPct =
      limit > 0 ? Math.round((spent / limit) * 1000) / 10 : 0;
    const remaining = Math.round((limit - spent) * 100) / 100;

    const status: BudgetItemProgress["status"] =
      utilizationPct >= 100
        ? "exceeded"
        : utilizationPct >= row.alert_threshold_pct
          ? "warning"
          : "healthy";

    const item: BudgetItemProgress = {
      id: row.id,
      category_id: row.category_id,
      category_name:
        row.category_id === null
          ? "Overall Monthly Budget"
          : rawCat?.name ?? "Category",
      category_color:
        row.category_id === null ? "#10b981" : rawCat?.color ?? "#64748b",
      month: row.month,
      limit_amount: limit,
      spent_amount: spent,
      remaining_amount: remaining,
      utilization_pct: utilizationPct,
      alert_threshold_pct: row.alert_threshold_pct,
      status,
    };

    if (row.category_id === null) {
      overallBudget = item;
    } else {
      categoryBudgets.push(item);
    }
  }

  categoryBudgets.sort((a, b) => b.utilization_pct - a.utilization_pct);

  return {
    overallBudget,
    categoryBudgets,
    totalMonthlySpent,
  };
}
