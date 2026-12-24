export interface DashboardCategoryRef {
  id: string;
  name: string;
  color: string;
  icon: string;
}

export interface DashboardTransactionItem {
  id: string;
  type: "income" | "expense";
  amount: number;
  currency: string;
  description: string;
  merchant: string | null;
  transaction_date: string;
  payment_method: string | null;
  category: DashboardCategoryRef | null;
}

export interface RawDashboardTransactionRow {
  id: string;
  type: "income" | "expense";
  amount: number | string;
  currency: string;
  description: string;
  merchant: string | null;
  transaction_date: string;
  payment_method: string | null;
  category: DashboardCategoryRef | DashboardCategoryRef[] | null;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface MonthlyCashflowPoint {
  monthKey: string;
  label: string;
  fullLabel: string;
  income: number;
  expenses: number;
  net: number;
}

export interface MonthlyBudgetPlanSummary {
  monthKey: string;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlyBudgetLimit: number | null;
  hasOverallBudget: boolean;
  availableBudget: number | null;
  isOverBudget: boolean;
  overBudgetAmount: number;
  reservedSavings: number | null;
  hasBudgetShortfall: boolean;
  budgetShortfallAmount: number;
  actualMonthlyNet: number;
}

export interface FinancialDashboardSummary {
  totalBalance: number;
  totalIncome: number;
  totalExpenses: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlySavings: number;
  monthlySavingsRatePct: number | null;
  monthlyPlan: MonthlyBudgetPlanSummary;
  currentMonthKey: string;
  currentMonthLabel: string;
  transactionCount: number;
  recentTransactions: DashboardTransactionItem[];
  expenseByCategoryCurrentMonth: CategoryBreakdownItem[];
  expenseByCategoryAllTime: CategoryBreakdownItem[];
  monthlySeries: MonthlyCashflowPoint[];
  hasCashflowData: boolean;
}

export function parseAmount(value: number | string | null | undefined): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function getMonthKeyFromDateString(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export const INDIA_TIMEZONE = "Asia/Kolkata";

function getIndiaDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: INDIA_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);

    const year = Number(parts.find((p) => p.type === "year")?.value);
    const month = Number(parts.find((p) => p.type === "month")?.value);
    const day = Number(parts.find((p) => p.type === "day")?.value);
    if (
      Number.isInteger(year) &&
      Number.isInteger(month) &&
      Number.isInteger(day)
    ) {
      return { year, month, day };
    }
  } catch {
    // Fallback if Intl timezone data is restricted
  }
  // IST is fixed UTC+05:30 with no DST
  const ist = new Date(date.getTime() + 330 * 60 * 1000);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth() + 1,
    day: ist.getUTCDate(),
  };
}

export function getLocalIsoDate(date: Date = new Date()): string {
  const { year, month, day } = getIndiaDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getLocalMonthKey(date: Date = new Date()): string {
  const { year, month } = getIndiaDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}`;
}

/**
 * Normalizes the India-local (Asia/Kolkata) calendar date into a UTC-noon Date
 * so month and day calculations match IST even on UTC servers between 00:00 and 05:30 IST.
 */
export function localCalendarAsUtcDate(date: Date = new Date()): Date {
  const { year, month, day } = getIndiaDateParts(date);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

export interface DailyGroupedTransactions<
  T extends { transaction_date: string; type: "income" | "expense"; amount: number },
> {
  date: string;
  income: number;
  expenses: number;
  net: number;
  items: T[];
}

export function groupTransactionsByDay<
  T extends { transaction_date: string; type: "income" | "expense"; amount: number },
>(items: readonly T[]): DailyGroupedTransactions<T>[] {
  const map = new Map<string, DailyGroupedTransactions<T>>();

  for (const item of items) {
    const amt = parseAmount(item.amount);
    const dateKey = item.transaction_date;
    let bucket = map.get(dateKey);
    if (!bucket) {
      bucket = {
        date: dateKey,
        income: 0,
        expenses: 0,
        net: 0,
        items: [],
      };
      map.set(dateKey, bucket);
    }
    if (amt > 0) {
      if (item.type === "income") {
        bucket.income += amt;
      } else {
        bucket.expenses += amt;
      }
    }
    bucket.items.push(item);
  }

  return Array.from(map.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((group) => {
      const income = Math.round(group.income * 100) / 100;
      const expenses = Math.round(group.expenses * 100) / 100;
      return {
        ...group,
        income,
        expenses,
        net: Math.round((income - expenses) * 100) / 100,
      };
    });
}

export function getMonthKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function getRecentMonths(
  referenceDate: Date,
  count = 6
): Array<{ monthKey: string; label: string; fullLabel: string }> {
  const shortFmt = new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
  });
  const fullFmt = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const baseYear = referenceDate.getUTCFullYear();
  const baseMonth = referenceDate.getUTCMonth();
  const result: Array<{ monthKey: string; label: string; fullLabel: string }> = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(baseYear, baseMonth - offset, 1));
    result.push({
      monthKey: getMonthKey(d),
      label: shortFmt.format(d),
      fullLabel: fullFmt.format(d),
    });
  }

  return result;
}

export function normalizeTransactions(
  rows: RawDashboardTransactionRow[]
): DashboardTransactionItem[] {
  const seenIds = new Set<string>();
  const normalized: DashboardTransactionItem[] = [];

  for (const row of rows) {
    if (row.id) {
      if (seenIds.has(row.id)) continue;
      seenIds.add(row.id);
    }

    const rawCat = Array.isArray(row.category)
      ? row.category[0] ?? null
      : row.category ?? null;

    normalized.push({
      id: row.id,
      type: row.type,
      amount: parseAmount(row.amount),
      currency: row.currency,
      description: row.description,
      merchant: row.merchant,
      transaction_date: row.transaction_date,
      payment_method: row.payment_method,
      category: rawCat,
    });
  }

  return normalized;
}

export function aggregateExpensesByCategory(
  transactions: DashboardTransactionItem[],
  monthKeyFilter?: string
): CategoryBreakdownItem[] {
  const grouped = new Map<
    string,
    { categoryId: string; name: string; color: string; amount: number; count: number }
  >();

  let totalExpenses = 0;

  for (const tx of transactions) {
    if (tx.type !== "expense") continue;
    if (
      monthKeyFilter &&
      getMonthKeyFromDateString(tx.transaction_date) !== monthKeyFilter
    ) {
      continue;
    }

    const amount = parseAmount(tx.amount);
    if (amount <= 0) continue;

    totalExpenses += amount;
    const categoryId = tx.category?.id ?? "uncategorized";
    const name = tx.category?.name ?? "Uncategorized";
    const color = tx.category?.color ?? "#71717a";

    const existing = grouped.get(categoryId);
    if (existing) {
      existing.amount += amount;
      existing.count += 1;
    } else {
      grouped.set(categoryId, {
        categoryId,
        name,
        color,
        amount,
        count: 1,
      });
    }
  }

  if (totalExpenses <= 0) {
    return [];
  }

  return Array.from(grouped.values())
    .sort((a, b) => b.amount - a.amount)
    .map((item) => ({
      ...item,
      amount: Math.round(item.amount * 100) / 100,
      percentage: Math.round((item.amount / totalExpenses) * 1000) / 10,
    }));
}

/**
 * Computes the monthly income vs spending budget vs reserved savings model:
 * - Available Budget = Monthly Budget - Total Monthly Expenses
 * - Reserved Savings = Total Monthly Income - Monthly Spending Budget
 */
export function computeMonthlyBudgetPlan(params: {
  monthKey: string;
  monthlyIncome: number | string | null | undefined;
  monthlyExpenses: number | string | null | undefined;
  overallBudgetLimit?: number | string | null;
}): MonthlyBudgetPlanSummary {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const monthlyIncome = round2(Math.max(0, parseAmount(params.monthlyIncome)));
  const monthlyExpenses = round2(Math.max(0, parseAmount(params.monthlyExpenses)));
  const parsedLimit = parseAmount(params.overallBudgetLimit);
  const hasOverallBudget = parsedLimit > 0;
  const monthlyBudgetLimit = hasOverallBudget ? round2(parsedLimit) : null;
  const actualMonthlyNet = round2(monthlyIncome - monthlyExpenses);

  if (monthlyBudgetLimit === null) {
    return {
      monthKey: params.monthKey,
      monthlyIncome,
      monthlyExpenses,
      monthlyBudgetLimit: null,
      hasOverallBudget: false,
      availableBudget: null,
      isOverBudget: false,
      overBudgetAmount: 0,
      reservedSavings: null,
      hasBudgetShortfall: false,
      budgetShortfallAmount: 0,
      actualMonthlyNet,
    };
  }

  const availableBudget = round2(monthlyBudgetLimit - monthlyExpenses);
  const isOverBudget = availableBudget < 0;
  const overBudgetAmount = isOverBudget ? round2(Math.abs(availableBudget)) : 0;
  const reservedSavings = round2(monthlyIncome - monthlyBudgetLimit);
  const hasBudgetShortfall = reservedSavings < 0;
  const budgetShortfallAmount = hasBudgetShortfall
    ? round2(Math.abs(reservedSavings))
    : 0;

  return {
    monthKey: params.monthKey,
    monthlyIncome,
    monthlyExpenses,
    monthlyBudgetLimit,
    hasOverallBudget: true,
    availableBudget,
    isOverBudget,
    overBudgetAmount,
    reservedSavings,
    hasBudgetShortfall,
    budgetShortfallAmount,
    actualMonthlyNet,
  };
}

export function buildFinancialDashboardSummary(
  rawRows: RawDashboardTransactionRow[],
  referenceDate: Date = new Date(),
  overallBudgetLimit?: number | string | null
): FinancialDashboardSummary {
  const transactions = normalizeTransactions(rawRows);
  const months = getRecentMonths(referenceDate, 6);
  const currentMonth = months[months.length - 1];
  const currentMonthKey = currentMonth.monthKey;

  const monthlyMap = new Map<string, { income: number; expenses: number }>();
  for (const m of months) {
    monthlyMap.set(m.monthKey, { income: 0, expenses: 0 });
  }

  let totalIncome = 0;
  let totalExpenses = 0;
  let monthlyIncome = 0;
  let monthlyExpenses = 0;

  for (const tx of transactions) {
    const amount = parseAmount(tx.amount);
    if (amount <= 0) continue;
    const txMonthKey = getMonthKeyFromDateString(tx.transaction_date);

    if (tx.type === "income") {
      totalIncome += amount;
      if (txMonthKey === currentMonthKey) {
        monthlyIncome += amount;
      }
      const bucket = monthlyMap.get(txMonthKey);
      if (bucket) {
        bucket.income += amount;
      }
    } else {
      totalExpenses += amount;
      if (txMonthKey === currentMonthKey) {
        monthlyExpenses += amount;
      }
      const bucket = monthlyMap.get(txMonthKey);
      if (bucket) {
        bucket.expenses += amount;
      }
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;

  const totalIncomeRounded = round2(totalIncome);
  const totalExpensesRounded = round2(totalExpenses);
  const totalBalance = round2(totalIncomeRounded - totalExpensesRounded);
  const monthlyIncomeRounded = round2(monthlyIncome);
  const monthlyExpensesRounded = round2(monthlyExpenses);
  const monthlySavings = round2(monthlyIncomeRounded - monthlyExpensesRounded);
  const monthlySavingsRatePct =
    monthlyIncomeRounded > 0
      ? Math.round((monthlySavings / monthlyIncomeRounded) * 1000) / 10
      : null;

  const monthlySeries: MonthlyCashflowPoint[] = months.map((m) => {
    const bucket = monthlyMap.get(m.monthKey) ?? { income: 0, expenses: 0 };
    const inc = round2(bucket.income);
    const exp = round2(bucket.expenses);
    return {
      monthKey: m.monthKey,
      label: m.label,
      fullLabel: m.fullLabel,
      income: inc,
      expenses: exp,
      net: round2(inc - exp),
    };
  });

  const hasCashflowData = monthlySeries.some(
    (point) => point.income > 0 || point.expenses > 0
  );

  const monthlyPlan = computeMonthlyBudgetPlan({
    monthKey: currentMonthKey,
    monthlyIncome: monthlyIncomeRounded,
    monthlyExpenses: monthlyExpensesRounded,
    overallBudgetLimit,
  });

  return {
    totalBalance,
    totalIncome: totalIncomeRounded,
    totalExpenses: totalExpensesRounded,
    monthlyIncome: monthlyIncomeRounded,
    monthlyExpenses: monthlyExpensesRounded,
    monthlySavings,
    monthlySavingsRatePct,
    monthlyPlan,
    currentMonthKey,
    currentMonthLabel: currentMonth.fullLabel,
    transactionCount: transactions.length,
    recentTransactions: transactions.slice(0, 6),
    expenseByCategoryCurrentMonth: aggregateExpensesByCategory(
      transactions,
      currentMonthKey
    ),
    expenseByCategoryAllTime: aggregateExpensesByCategory(transactions),
    monthlySeries,
    hasCashflowData,
  };
}
