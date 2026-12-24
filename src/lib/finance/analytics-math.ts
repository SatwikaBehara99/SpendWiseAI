import {
  aggregateExpensesByCategory,
  computeMonthlyBudgetPlan,
  getMonthKeyFromDateString,
  getRecentMonths,
  normalizeTransactions,
  type CategoryBreakdownItem,
  type DashboardTransactionItem,
  type MonthlyBudgetPlanSummary,
  type RawDashboardTransactionRow,
} from "./summary";

export type AnalyticsRange = "3m" | "6m" | "12m" | "all";

export interface AnalyticsMonthlyPoint {
  monthKey: string;
  label: string;
  fullLabel: string;
  income: number;
  expenses: number;
  net: number;
  savingsRatePct: number | null;
}

export interface DailyCashflowPoint {
  date: string;
  income: number;
  expenses: number;
  net: number;
  count: number;
}

export interface MonthComparisonSummary {
  currentMonthKey: string;
  currentMonthLabel: string;
  previousMonthKey: string;
  previousMonthLabel: string;
  currentIncome: number;
  previousIncome: number;
  incomeDelta: number;
  currentExpenses: number;
  previousExpenses: number;
  expensesDelta: number;
  currentSavings: number;
  previousSavings: number;
  savingsDelta: number;
}

export interface PaymentMethodBreakdownItem {
  method: string;
  label: string;
  expenseTotal: number;
  incomeTotal: number;
  count: number;
  percentageOfExpenses: number;
}

export interface AnalyticsCustomDateRange {
  from?: string | null;
  to?: string | null;
}

export interface AnalyticsSummary {
  range: AnalyticsRange;
  fromDate: string | null;
  toDate: string;
  totalIncome: number;
  totalExpenses: number;
  netCashflow: number;
  savingsRatePct: number | null;
  avgMonthlyExpenses: number;
  transactionCount: number;
  monthlySeries: AnalyticsMonthlyPoint[];
  dailySeries: DailyCashflowPoint[];
  monthComparison: MonthComparisonSummary;
  currentMonthBudgetPlan: MonthlyBudgetPlanSummary;
  categoryBreakdown: CategoryBreakdownItem[];
  paymentMethods: PaymentMethodBreakdownItem[];
}

export function normalizeAnalyticsRange(
  input: string | null | undefined
): AnalyticsRange {
  if (input === "3m" || input === "6m" || input === "12m" || input === "all") {
    return input;
  }
  return "6m";
}

function getRangeMonthCount(range: AnalyticsRange): number | null {
  switch (range) {
    case "3m":
      return 3;
    case "6m":
      return 6;
    case "12m":
      return 12;
    case "all":
      return null;
  }
}

export function getAnalyticsStartDate(
  range: AnalyticsRange,
  referenceDate = new Date()
): string | null {
  const monthCount = getRangeMonthCount(range);
  if (!monthCount) {
    return null;
  }

  const start = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth() - (monthCount - 1),
      1
    )
  );

  return start.toISOString().slice(0, 10);
}

function formatPaymentMethodLabel(method: string): string {
  if (method === "unspecified") {
    return "Unspecified";
  }
  return method
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function buildAllMonthBuckets(
  transactions: DashboardTransactionItem[],
  referenceDate: Date
): Array<{ monthKey: string; label: string; fullLabel: string }> {
  if (transactions.length === 0) {
    return getRecentMonths(referenceDate, 6);
  }

  let minKey = getMonthKeyFromDateString(transactions[0].transaction_date);
  let maxKey = minKey;

  for (const tx of transactions) {
    const key = getMonthKeyFromDateString(tx.transaction_date);
    if (key < minKey) minKey = key;
    if (key > maxKey) maxKey = key;
  }

  const currentKey = `${referenceDate.getUTCFullYear()}-${String(
    referenceDate.getUTCMonth() + 1
  ).padStart(2, "0")}`;
  if (currentKey > maxKey) {
    maxKey = currentKey;
  }

  const [startYear, startMonth] = minKey.split("-").map(Number);
  const [endYear, endMonth] = maxKey.split("-").map(Number);

  const shortFmt = new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
  });
  const fullFmt = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const result: Array<{ monthKey: string; label: string; fullLabel: string }> =
    [];
  let cursorYear = startYear;
  let cursorMonth = startMonth;

  while (
    cursorYear < endYear ||
    (cursorYear === endYear && cursorMonth <= endMonth)
  ) {
    const date = new Date(Date.UTC(cursorYear, cursorMonth - 1, 1));
    const monthKey = `${cursorYear}-${String(cursorMonth).padStart(2, "0")}`;
    const shortYear = String(cursorYear).slice(-2);
    result.push({
      monthKey,
      label: `${shortFmt.format(date)} '${shortYear}`,
      fullLabel: fullFmt.format(date),
    });

    cursorMonth += 1;
    if (cursorMonth > 12) {
      cursorMonth = 1;
      cursorYear += 1;
    }

    if (result.length >= 48) {
      break;
    }
  }

  return result;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function buildAnalyticsData(
  rawRows: RawDashboardTransactionRow[],
  rangeInput: string | null | undefined = "6m",
  referenceDate = new Date(),
  customRange?: AnalyticsCustomDateRange,
  overallBudgetLimit?: number | string | null
): AnalyticsSummary {
  const range = normalizeAnalyticsRange(rangeInput);
  const customFrom = customRange?.from?.trim() || null;
  const customTo = customRange?.to?.trim() || null;
  const refYear = referenceDate.getUTCFullYear();
  const refMonth = String(referenceDate.getUTCMonth() + 1).padStart(2, "0");
  const refDay = String(referenceDate.getUTCDate()).padStart(2, "0");
  const fromDate = customFrom ?? getAnalyticsStartDate(range, referenceDate);
  const toDate = customTo ?? `${refYear}-${refMonth}-${refDay}`;

  const allTransactions = normalizeTransactions(rawRows);
  const filteredTransactions = allTransactions.filter((tx) => {
    if (tx.amount <= 0) return false;
    if (fromDate && tx.transaction_date < fromDate) return false;
    if (customTo && tx.transaction_date > customTo) return false;
    return true;
  });

  const monthCount = getRangeMonthCount(range);
  const monthBuckets =
    customFrom || !monthCount
      ? buildAllMonthBuckets(filteredTransactions, referenceDate)
      : getRecentMonths(referenceDate, monthCount);

  const monthlyMap = new Map<
    string,
    { income: number; expenses: number }
  >();
  for (const bucket of monthBuckets) {
    monthlyMap.set(bucket.monthKey, { income: 0, expenses: 0 });
  }

  // Always compute accurate current-month vs previous-month totals from allTransactions
  const twoMonths = getRecentMonths(referenceDate, 2);
  const prevMonthMeta = twoMonths[0];
  const currMonthMeta = twoMonths[1];
  let currMonthIncome = 0;
  let currMonthExpenses = 0;
  let prevMonthIncome = 0;
  let prevMonthExpenses = 0;

  for (const tx of allTransactions) {
    if (tx.amount <= 0) continue;
    const mKey = getMonthKeyFromDateString(tx.transaction_date);
    if (mKey === currMonthMeta.monthKey) {
      if (tx.type === "income") currMonthIncome += tx.amount;
      else currMonthExpenses += tx.amount;
    } else if (mKey === prevMonthMeta.monthKey) {
      if (tx.type === "income") prevMonthIncome += tx.amount;
      else prevMonthExpenses += tx.amount;
    }
  }

  let totalIncome = 0;
  let totalExpenses = 0;
  const dailyMap = new Map<
    string,
    { income: number; expenses: number; count: number }
  >();
  const paymentMap = new Map<
    string,
    { expenseTotal: number; incomeTotal: number; count: number }
  >();

  for (const tx of filteredTransactions) {
    const mKey = getMonthKeyFromDateString(tx.transaction_date);
    const monthAgg = monthlyMap.get(mKey);
    const methodKey = tx.payment_method?.trim().toLowerCase() || "unspecified";
    const methodAgg = paymentMap.get(methodKey) ?? {
      expenseTotal: 0,
      incomeTotal: 0,
      count: 0,
    };
    methodAgg.count += 1;

    const dayAgg = dailyMap.get(tx.transaction_date) ?? {
      income: 0,
      expenses: 0,
      count: 0,
    };
    dayAgg.count += 1;

    if (tx.type === "income") {
      totalIncome += tx.amount;
      dayAgg.income += tx.amount;
      methodAgg.incomeTotal += tx.amount;
      if (monthAgg) {
        monthAgg.income += tx.amount;
      }
    } else {
      totalExpenses += tx.amount;
      dayAgg.expenses += tx.amount;
      methodAgg.expenseTotal += tx.amount;
      if (monthAgg) {
        monthAgg.expenses += tx.amount;
      }
    }

    dailyMap.set(tx.transaction_date, dayAgg);
    paymentMap.set(methodKey, methodAgg);
  }

  const monthlySeries: AnalyticsMonthlyPoint[] = monthBuckets.map((bucket) => {
    const totals = monthlyMap.get(bucket.monthKey) ?? {
      income: 0,
      expenses: 0,
    };
    const inc = round2(totals.income);
    const exp = round2(totals.expenses);
    const net = round2(inc - exp);
    const savingsRatePct = inc > 0 ? Math.round((net / inc) * 100) : null;
    return {
      monthKey: bucket.monthKey,
      label: bucket.label,
      fullLabel: bucket.fullLabel,
      income: inc,
      expenses: exp,
      net,
      savingsRatePct,
    };
  });

  const dailySeries: DailyCashflowPoint[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 31)
    .map(([date, agg]) => {
      const inc = round2(agg.income);
      const exp = round2(agg.expenses);
      return {
        date,
        income: inc,
        expenses: exp,
        net: round2(inc - exp),
        count: agg.count,
      };
    });

  const currentIncome = round2(currMonthIncome);
  const previousIncome = round2(prevMonthIncome);
  const currentExpenses = round2(currMonthExpenses);
  const previousExpenses = round2(prevMonthExpenses);
  const currentSavings = round2(currentIncome - currentExpenses);
  const previousSavings = round2(previousIncome - previousExpenses);

  const monthComparison: MonthComparisonSummary = {
    currentMonthKey: currMonthMeta.monthKey,
    currentMonthLabel: currMonthMeta.fullLabel,
    previousMonthKey: prevMonthMeta.monthKey,
    previousMonthLabel: prevMonthMeta.fullLabel,
    currentIncome,
    previousIncome,
    incomeDelta: round2(currentIncome - previousIncome),
    currentExpenses,
    previousExpenses,
    expensesDelta: round2(currentExpenses - previousExpenses),
    currentSavings,
    previousSavings,
    savingsDelta: round2(currentSavings - previousSavings),
  };

  const totalIncomeRounded = round2(totalIncome);
  const totalExpensesRounded = round2(totalExpenses);
  const netCashflow = round2(totalIncomeRounded - totalExpensesRounded);
  const savingsRatePct =
    totalIncomeRounded > 0
      ? Math.round((netCashflow / totalIncomeRounded) * 100)
      : null;
  const activeMonths = Math.max(monthlySeries.length, 1);
  const avgMonthlyExpenses = round2(totalExpensesRounded / activeMonths);

  const categoryBreakdown = aggregateExpensesByCategory(filteredTransactions);

  const paymentMethods: PaymentMethodBreakdownItem[] = Array.from(
    paymentMap.entries()
  )
    .map(([method, agg]) => ({
      method,
      label: formatPaymentMethodLabel(method),
      expenseTotal: round2(agg.expenseTotal),
      incomeTotal: round2(agg.incomeTotal),
      count: agg.count,
      percentageOfExpenses:
        totalExpensesRounded > 0
          ? (agg.expenseTotal / totalExpensesRounded) * 100
          : 0,
    }))
    .sort(
      (a, b) =>
        b.expenseTotal - a.expenseTotal ||
        b.incomeTotal - a.incomeTotal ||
        b.count - a.count
    );

  const currentMonthBudgetPlan = computeMonthlyBudgetPlan({
    monthKey: currMonthMeta.monthKey,
    monthlyIncome: currentIncome,
    monthlyExpenses: currentExpenses,
    overallBudgetLimit,
  });

  return {
    range,
    fromDate,
    toDate,
    totalIncome: totalIncomeRounded,
    totalExpenses: totalExpensesRounded,
    netCashflow,
    savingsRatePct,
    avgMonthlyExpenses,
    transactionCount: filteredTransactions.length,
    monthlySeries,
    dailySeries,
    monthComparison,
    currentMonthBudgetPlan,
    categoryBreakdown,
    paymentMethods,
  };
}
