import {
  aggregateExpensesByCategory,
  getMonthKeyFromDateString,
  getRecentMonths,
  normalizeTransactions,
  type CategoryBreakdownItem,
  type DashboardTransactionItem,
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

export interface PaymentMethodBreakdownItem {
  method: string;
  label: string;
  expenseTotal: number;
  incomeTotal: number;
  count: number;
  percentageOfExpenses: number;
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

export function buildAnalyticsData(
  rawRows: RawDashboardTransactionRow[],
  rangeInput: string | null | undefined = "6m",
  referenceDate = new Date()
): AnalyticsSummary {
  const range = normalizeAnalyticsRange(rangeInput);
  const fromDate = getAnalyticsStartDate(range, referenceDate);
  const toDate = referenceDate.toISOString().slice(0, 10);

  const allTransactions = normalizeTransactions(rawRows);
  const filteredTransactions = fromDate
    ? allTransactions.filter((tx) => tx.transaction_date >= fromDate)
    : allTransactions;

  const monthCount = getRangeMonthCount(range);
  const monthBuckets = monthCount
    ? getRecentMonths(referenceDate, monthCount)
    : buildAllMonthBuckets(filteredTransactions, referenceDate);

  const monthlyMap = new Map<
    string,
    { income: number; expenses: number }
  >();
  for (const bucket of monthBuckets) {
    monthlyMap.set(bucket.monthKey, { income: 0, expenses: 0 });
  }

  let totalIncome = 0;
  let totalExpenses = 0;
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

    if (tx.type === "income") {
      totalIncome += tx.amount;
      methodAgg.incomeTotal += tx.amount;
      if (monthAgg) {
        monthAgg.income += tx.amount;
      }
    } else {
      totalExpenses += tx.amount;
      methodAgg.expenseTotal += tx.amount;
      if (monthAgg) {
        monthAgg.expenses += tx.amount;
      }
    }

    paymentMap.set(methodKey, methodAgg);
  }

  const monthlySeries: AnalyticsMonthlyPoint[] = monthBuckets.map((bucket) => {
    const totals = monthlyMap.get(bucket.monthKey) ?? {
      income: 0,
      expenses: 0,
    };
    const net = totals.income - totals.expenses;
    const savingsRatePct =
      totals.income > 0 ? Math.round((net / totals.income) * 100) : null;
    return {
      monthKey: bucket.monthKey,
      label: bucket.label,
      fullLabel: bucket.fullLabel,
      income: totals.income,
      expenses: totals.expenses,
      net,
      savingsRatePct,
    };
  });

  const netCashflow = totalIncome - totalExpenses;
  const savingsRatePct =
    totalIncome > 0 ? Math.round((netCashflow / totalIncome) * 100) : null;
  const activeMonths = Math.max(monthlySeries.length, 1);
  const avgMonthlyExpenses = totalExpenses / activeMonths;

  const categoryBreakdown = aggregateExpensesByCategory(filteredTransactions);

  const paymentMethods: PaymentMethodBreakdownItem[] = Array.from(
    paymentMap.entries()
  )
    .map(([method, agg]) => ({
      method,
      label: formatPaymentMethodLabel(method),
      expenseTotal: agg.expenseTotal,
      incomeTotal: agg.incomeTotal,
      count: agg.count,
      percentageOfExpenses:
        totalExpenses > 0 ? (agg.expenseTotal / totalExpenses) * 100 : 0,
    }))
    .sort(
      (a, b) =>
        b.expenseTotal - a.expenseTotal ||
        b.incomeTotal - a.incomeTotal ||
        b.count - a.count
    );

  return {
    range,
    fromDate,
    toDate,
    totalIncome,
    totalExpenses,
    netCashflow,
    savingsRatePct,
    avgMonthlyExpenses,
    transactionCount: filteredTransactions.length,
    monthlySeries,
    categoryBreakdown,
    paymentMethods,
  };
}
