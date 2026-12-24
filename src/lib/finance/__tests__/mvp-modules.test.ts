import test from "node:test";
import assert from "node:assert/strict";
import {
  computeBudgetProgressList,
  getMonthDateBounds,
} from "../budgets-math";
import {
  computeNextDueDate,
  estimateMonthlyEquivalent,
} from "../bills-math";
import {
  buildReceiptStoragePath,
  isReceiptPathValidForWorkspace,
  sanitizeReceiptFilename,
} from "../receipts";
import { buildAnalyticsData } from "../analytics-math";
import {
  buildFinancialDashboardSummary,
  computeMonthlyBudgetPlan,
  getLocalIsoDate,
  getLocalMonthKey,
  groupTransactionsByDay,
  localCalendarAsUtcDate,
  normalizeTransactions,
} from "../summary";
import { buildCsvDocument, escapeCsvCell } from "../../csv";
import {
  CATEGORY_ICON_PRESETS,
  categorySchema,
  categoryUpdateSchema,
} from "../../validations/category-budget";
import { formatCurrency, resolveWorkspaceCurrency } from "../../utils";

test("getMonthDateBounds computes UTC start and next-month boundary accurately", () => {
  assert.deepEqual(getMonthDateBounds("2026-12"), {
    monthDate: "2026-12-01",
    nextMonthDate: "2027-01-01",
  });
});

test("computeBudgetProgressList aggregates overall and category spend with alert states", () => {
  const result = computeBudgetProgressList(
    [
      {
        id: "b-overall",
        category_id: null,
        month: "2026-12-01",
        limit_amount: 1000,
        alert_threshold_pct: 80,
        category: null,
      },
      {
        id: "b-food",
        category_id: "cat-food",
        month: "2026-12-01",
        limit_amount: 200,
        alert_threshold_pct: 80,
        category: { id: "cat-food", name: "Food", color: "#f97316" },
      },
      {
        id: "b-rent",
        category_id: "cat-rent",
        month: "2026-12-01",
        limit_amount: 500,
        alert_threshold_pct: 80,
        category: { id: "cat-rent", name: "Housing", color: "#3b82f6" },
      },
    ],
    [
      { category_id: "cat-food", amount: 220 },
      { category_id: "cat-rent", amount: 425 },
    ]
  );

  assert.equal(result.totalMonthlySpent, 645);
  assert.equal(result.overallBudget?.status, "healthy");
  assert.equal(result.overallBudget?.remaining_amount, 355);
  assert.equal(result.categoryBudgets[0]?.category_name, "Food");
  assert.equal(result.categoryBudgets[0]?.status, "exceeded");
  assert.equal(result.categoryBudgets[1]?.category_name, "Housing");
  assert.equal(result.categoryBudgets[1]?.status, "warning");
});

test("computeNextDueDate handles end-of-month clamping and frequencies", () => {
  assert.equal(computeNextDueDate("2026-01-31", "monthly"), "2026-02-28");
  assert.equal(computeNextDueDate("2026-12-10", "weekly"), "2026-12-17");
  assert.equal(computeNextDueDate("2026-12-10", "biweekly"), "2026-12-24");
  assert.equal(computeNextDueDate("2026-12-10", "quarterly"), "2027-03-10");
  assert.equal(computeNextDueDate("2024-02-29", "yearly"), "2025-02-28");
  assert.equal(computeNextDueDate("2026-12-10", "one_time"), null);
});

test("estimateMonthlyEquivalent normalizes recurring bill frequencies", () => {
  assert.equal(estimateMonthlyEquivalent(120, "monthly"), 120);
  assert.equal(estimateMonthlyEquivalent(300, "quarterly"), 100);
  assert.equal(estimateMonthlyEquivalent(1200, "yearly"), 100);
  assert.equal(estimateMonthlyEquivalent(500, "one_time"), 0);
});

test("receipt helpers sanitize filenames and enforce workspace/user prefix format", () => {
  assert.equal(
    sanitizeReceiptFilename("  My Grocery Invoice #1 (2026).pdf "),
    "My_Grocery_Invoice_1_2026_.pdf"
  );

  const wsId = "11111111-1111-4111-8111-111111111111";
  const userId = "22222222-2222-4222-8222-222222222222";
  const path = buildReceiptStoragePath(wsId, userId, "coffee receipt.png");

  assert.equal(isReceiptPathValidForWorkspace(path, wsId), true);
  assert.equal(
    isReceiptPathValidForWorkspace(
      "99999999-9999-4999-8999-999999999999/22222222-2222-4222-8222-222222222222/a.png",
      wsId
    ),
    false
  );
  assert.equal(
    isReceiptPathValidForWorkspace(`${wsId}/not-a-uuid/a.png`, wsId),
    false
  );
});

test("CSV helpers escape special characters and neutralize spreadsheet formula injection", () => {
  assert.equal(escapeCsvCell("=CMD()"), "'=CMD()");
  assert.equal(escapeCsvCell("+123"), "'+123");
  assert.equal(escapeCsvCell('Coffee, "Latte"'), '"Coffee, ""Latte"""');

  const csv = buildCsvDocument(
    [{ date: "2026-12-10", note: "=SUM(A1:A2)", amount: 14.5 }],
    [
      { key: "date", header: "Date" },
      { key: "note", header: "Note" },
      { key: "amount", header: "Amount" },
    ]
  );

  assert.equal(csv, "Date,Note,Amount\r\n2026-12-10,'=SUM(A1:A2),14.5");
});

test("buildAnalyticsData filters date windows and computes payment method & category breakdowns", () => {
  const ref = new Date("2026-12-10T12:00:00Z");
  const rows = [
    {
      id: "1",
      type: "income" as const,
      amount: 4000,
      currency: "INR",
      description: "Salary",
      merchant: "Employer",
      transaction_date: "2026-12-01",
      payment_method: "bank_transfer",
      category: { id: "c1", name: "Salary", color: "#10b981", icon: "wallet" },
    },
    {
      id: "2",
      type: "expense" as const,
      amount: 1000,
      currency: "INR",
      description: "Rent",
      merchant: "Landlord",
      transaction_date: "2026-11-15",
      payment_method: "bank_transfer",
      category: { id: "c2", name: "Housing", color: "#3b82f6", icon: "home" },
    },
    {
      id: "3",
      type: "expense" as const,
      amount: 500,
      currency: "INR",
      description: "Old vacation",
      merchant: "Airline",
      transaction_date: "2026-01-10",
      payment_method: "card",
      category: { id: "c3", name: "Travel", color: "#8b5cf6", icon: "plane" },
    },
  ];

  const threeMonth = buildAnalyticsData(rows, "3m", ref);
  assert.equal(threeMonth.fromDate, "2026-10-01");
  assert.equal(threeMonth.transactionCount, 2);
  assert.equal(threeMonth.totalIncome, 4000);
  assert.equal(threeMonth.totalExpenses, 1000);
  assert.equal(threeMonth.netCashflow, 3000);
  assert.equal(threeMonth.savingsRatePct, 75);
  assert.equal(threeMonth.monthlySeries.length, 3);
  assert.equal(threeMonth.categoryBreakdown[0]?.name, "Housing");
  assert.equal(threeMonth.paymentMethods[0]?.label, "Bank Transfer");

  const allTime = buildAnalyticsData(rows, "all", ref);
  assert.equal(allTime.fromDate, null);
  assert.equal(allTime.transactionCount, 3);
  assert.equal(allTime.totalExpenses, 1500);

  // Month comparison & daily series
  assert.equal(threeMonth.monthComparison.currentMonthKey, "2026-12");
  assert.equal(threeMonth.monthComparison.previousMonthKey, "2026-11");
  assert.equal(threeMonth.monthComparison.currentIncome, 4000);
  assert.equal(threeMonth.monthComparison.previousExpenses, 1000);
  assert.equal(threeMonth.monthComparison.currentSavings, 4000);
  assert.equal(threeMonth.monthComparison.previousSavings, -1000);
  assert.equal(threeMonth.dailySeries.length, 2);
  assert.equal(threeMonth.dailySeries[0]?.date, "2026-12-01");

  // Custom date range filtering for a previous month
  const novOnly = buildAnalyticsData(rows, "all", ref, {
    from: "2026-11-01",
    to: "2026-11-30",
  });
  assert.equal(novOnly.transactionCount, 1);
  assert.equal(novOnly.totalExpenses, 1000);
  assert.equal(novOnly.totalIncome, 0);
});

test("computeBudgetProgressList excludes income transactions and computes ₹60,000 budget - ₹800 spend = ₹59,200 remaining", () => {
  const res = computeBudgetProgressList(
    [
      {
        id: "b-60k",
        category_id: null,
        month: "2026-12-01",
        limit_amount: 60000,
        alert_threshold_pct: 80,
        category: null,
      },
    ],
    [
      { category_id: null, amount: 60000, type: "income" },
      { category_id: "cat-1", amount: 800, type: "expense" },
    ]
  );

  assert.equal(res.totalMonthlySpent, 800);
  assert.equal(res.overallBudget?.limit_amount, 60000);
  assert.equal(res.overallBudget?.spent_amount, 800);
  assert.equal(res.overallBudget?.remaining_amount, 59200);
  assert.equal(res.overallBudget?.status, "healthy");
});

test("INR currency helpers format rupees cleanly and normalize legacy USD defaults", () => {
  assert.equal(resolveWorkspaceCurrency(undefined, undefined), "INR");
  assert.equal(resolveWorkspaceCurrency("USD", "USD"), "INR");
  assert.equal(resolveWorkspaceCurrency("EUR", "INR"), "EUR");

  assert.equal(formatCurrency(123456.78), "₹1,23,456.78");
  assert.equal(formatCurrency(2500, "USD"), "₹2,500.00");
  assert.equal(formatCurrency(2500, "INR"), "₹2,500.00");
});

test("India/Asia/Kolkata calendar helpers avoid midnight UTC date and month shifts", () => {
  // 2026-12-31T19:00:00Z is 2027-01-01 00:30:00 IST (already January 1 in India)
  const istNewYearUtc = new Date("2026-12-31T19:00:00.000Z");
  assert.equal(getLocalIsoDate(istNewYearUtc), "2027-01-01");
  assert.equal(getLocalMonthKey(istNewYearUtc), "2027-01");
  const normalizedUtc = localCalendarAsUtcDate(istNewYearUtc);
  assert.equal(normalizedUtc.getUTCFullYear(), 2027);
  assert.equal(normalizedUtc.getUTCMonth(), 0);
  assert.equal(normalizedUtc.getUTCDate(), 1);
});

test("dashboard financial balance handles empty, income-only, expense-only, same-day, month-boundary, and duplicate-ID scenarios", () => {
  const ref = new Date(Date.UTC(2026, 11, 15, 12, 0, 0));

  const emptySummary = buildFinancialDashboardSummary([], ref);
  assert.equal(emptySummary.totalBalance, 0);
  assert.equal(emptySummary.monthlySavings, 0);
  assert.equal(emptySummary.transactionCount, 0);

  const incomeOnly = buildFinancialDashboardSummary(
    [
      {
        id: "t1",
        type: "income",
        amount: 50000,
        currency: "INR",
        description: "Salary",
        merchant: null,
        transaction_date: "2026-12-01",
        payment_method: "bank",
        category: null,
      },
    ],
    ref
  );
  assert.equal(incomeOnly.totalBalance, 50000);
  assert.equal(incomeOnly.monthlySavings, 50000);

  const expenseOnly = buildFinancialDashboardSummary(
    [
      {
        id: "t2",
        type: "expense",
        amount: 1200,
        currency: "INR",
        description: "Fuel",
        merchant: null,
        transaction_date: "2026-12-02",
        payment_method: "upi",
        category: null,
      },
    ],
    ref
  );
  assert.equal(expenseOnly.totalBalance, -1200);
  assert.equal(expenseOnly.monthlySavings, -1200);

  // Deduplication + crossing month boundaries + multiple transactions on same date
  const mixed = [
    {
      id: "t-prev",
      type: "income" as const,
      amount: 10000,
      currency: "INR",
      description: "Nov Bonus",
      merchant: null,
      transaction_date: "2026-11-30",
      payment_method: "bank",
      category: null,
    },
    {
      id: "t-day-1",
      type: "income" as const,
      amount: 60000,
      currency: "INR",
      description: "Dec Salary",
      merchant: null,
      transaction_date: "2026-12-05",
      payment_method: "bank",
      category: null,
    },
    {
      id: "t-day-2",
      type: "expense" as const,
      amount: 2500,
      currency: "INR",
      description: "Groceries",
      merchant: null,
      transaction_date: "2026-12-05",
      payment_method: "upi",
      category: null,
    },
    // Duplicate ID simulated from overlapping paged fetch
    {
      id: "t-day-2",
      type: "expense" as const,
      amount: 2500,
      currency: "INR",
      description: "Groceries",
      merchant: null,
      transaction_date: "2026-12-05",
      payment_method: "upi",
      category: null,
    },
  ];

  const deduped = normalizeTransactions(mixed);
  assert.equal(deduped.length, 3);

  const summary = buildFinancialDashboardSummary(mixed, ref);
  assert.equal(summary.totalIncome, 70000);
  assert.equal(summary.totalExpenses, 2500);
  assert.equal(summary.totalBalance, 67500);
  assert.equal(summary.monthlyIncome, 60000);
  assert.equal(summary.monthlyExpenses, 2500);
  assert.equal(summary.monthlySavings, 57500);

  const daily = groupTransactionsByDay(deduped);
  assert.equal(daily[0]?.date, "2026-12-05");
  assert.equal(daily[0]?.income, 60000);
  assert.equal(daily[0]?.expenses, 2500);
  assert.equal(daily[0]?.net, 57500);
});

test("₹25,000 category budget warning does not trigger ₹1,00,000 overall budget warning", () => {
  const res = computeBudgetProgressList(
    [
      {
        id: "b-overall",
        category_id: null,
        month: "2026-12-01",
        limit_amount: 100000,
        alert_threshold_pct: 80,
        category: null,
      },
      {
        id: "b-cat",
        category_id: "cat-groceries",
        month: "2026-12-01",
        limit_amount: 25000,
        alert_threshold_pct: 80,
        category: { id: "cat-groceries", name: "Groceries", color: "#f59e0b" },
      },
    ],
    [{ category_id: "cat-groceries", amount: 21000, type: "expense" }]
  );

  assert.equal(res.overallBudget?.limit_amount, 100000);
  assert.equal(res.overallBudget?.spent_amount, 21000);
  assert.equal(res.overallBudget?.remaining_amount, 79000);
  assert.equal(res.overallBudget?.status, "healthy");

  assert.equal(res.categoryBudgets.length, 1);
  assert.equal(res.categoryBudgets[0]?.limit_amount, 25000);
  assert.equal(res.categoryBudgets[0]?.spent_amount, 21000);
  assert.equal(res.categoryBudgets[0]?.remaining_amount, 4000);
  assert.equal(res.categoryBudgets[0]?.status, "warning");
});

test("custom category creation and update schemas enforce valid names, icons, and hex colors", () => {
  const created = categorySchema.safeParse({
    name: "  Tuition  ",
    type: "expense",
    color: "#10b981",
    icon: CATEGORY_ICON_PRESETS[0].id,
  });
  assert.equal(created.success, true);

  const edited = categoryUpdateSchema.safeParse({
    name: "School Tuition",
    color: "#6366f1",
    icon: "graduation-cap",
  });
  assert.equal(edited.success, true);

  const badColor = categoryUpdateSchema.safeParse({
    name: "Valid",
    color: "not-a-hex",
    icon: "tag",
  });
  assert.equal(badColor.success, false);
});

test("monthly budget plan handles Acceptance Examples A and B, added income invariance, shortfall, and over-budget", () => {
  const ref = new Date(Date.UTC(2026, 11, 24, 12, 0, 0));

  // Example A: Salary ₹2,00,000, Budget ₹1,00,000, Expenses ₹0
  const exampleAInitial = buildFinancialDashboardSummary(
    [
      {
        id: "ex-a-sal",
        type: "income",
        amount: 200000,
        currency: "INR",
        description: "Salary",
        merchant: null,
        transaction_date: "2026-12-01",
        payment_method: "bank",
        category: null,
      },
    ],
    ref,
    100000
  );
  assert.equal(exampleAInitial.monthlyPlan.monthlyIncome, 200000);
  assert.equal(exampleAInitial.monthlyPlan.monthlyBudgetLimit, 100000);
  assert.equal(exampleAInitial.monthlyPlan.monthlyExpenses, 0);
  assert.equal(exampleAInitial.monthlyPlan.availableBudget, 100000);
  assert.equal(exampleAInitial.monthlyPlan.reservedSavings, 100000);
  assert.equal(exampleAInitial.monthlyPlan.isOverBudget, false);
  assert.equal(exampleAInitial.monthlyPlan.hasBudgetShortfall, false);

  // Example A after ₹200 expense: Available Budget = ₹99,800, Reserved Savings = ₹1,00,000
  const exampleAAfterExpense = buildFinancialDashboardSummary(
    [
      {
        id: "ex-a-sal",
        type: "income",
        amount: 200000,
        currency: "INR",
        description: "Salary",
        merchant: null,
        transaction_date: "2026-12-01",
        payment_method: "bank",
        category: null,
      },
      {
        id: "ex-a-exp",
        type: "expense",
        amount: 200,
        currency: "INR",
        description: "Snacks",
        merchant: null,
        transaction_date: "2026-12-24",
        payment_method: "upi",
        category: null,
      },
    ],
    ref,
    100000
  );
  assert.equal(exampleAAfterExpense.monthlyPlan.availableBudget, 99800);
  assert.equal(exampleAAfterExpense.monthlyPlan.reservedSavings, 100000);

  // Example B: Salary ₹2,00,000 + Part-time ₹50,000, Budget ₹80,000, Expenses ₹200
  const exampleBRows = [
    {
      id: "ex-b-sal",
      type: "income" as const,
      amount: 200000,
      currency: "INR",
      description: "Salary",
      merchant: null,
      transaction_date: "2026-12-01",
      payment_method: "bank",
      category: null,
    },
    {
      id: "ex-b-pt",
      type: "income" as const,
      amount: 50000,
      currency: "INR",
      description: "Part-time Consulting",
      merchant: null,
      transaction_date: "2026-12-10",
      payment_method: "bank",
      category: null,
    },
    {
      id: "ex-b-exp",
      type: "expense" as const,
      amount: 200,
      currency: "INR",
      description: "Tea",
      merchant: null,
      transaction_date: "2026-12-24",
      payment_method: "upi",
      category: null,
    },
  ];
  const exampleB = buildFinancialDashboardSummary(exampleBRows, ref, 80000);
  assert.equal(exampleB.monthlyPlan.monthlyIncome, 250000);
  assert.equal(exampleB.monthlyPlan.monthlyBudgetLimit, 80000);
  assert.equal(exampleB.monthlyPlan.monthlyExpenses, 200);
  assert.equal(exampleB.monthlyPlan.availableBudget, 79800);
  assert.equal(exampleB.monthlyPlan.reservedSavings, 170000);

  // Adding another income transaction does NOT increase Available Budget (₹79,800 stays ₹79,800)
  const exampleBMoreIncome = buildFinancialDashboardSummary(
    [
      ...exampleBRows,
      {
        id: "ex-b-bonus",
        type: "income" as const,
        amount: 25000,
        currency: "INR",
        description: "Year-end Bonus",
        merchant: null,
        transaction_date: "2026-12-24",
        payment_method: "bank",
        category: null,
      },
    ],
    ref,
    80000
  );
  assert.equal(exampleBMoreIncome.monthlyPlan.monthlyIncome, 275000);
  assert.equal(exampleBMoreIncome.monthlyPlan.monthlyBudgetLimit, 80000);
  assert.equal(exampleBMoreIncome.monthlyPlan.availableBudget, 79800);
  assert.equal(exampleBMoreIncome.monthlyPlan.reservedSavings, 195000);

  // Budget shortfall + over-budget checks
  const shortfall = computeMonthlyBudgetPlan({
    monthKey: "2026-12",
    monthlyIncome: 60000,
    monthlyExpenses: 85000,
    overallBudgetLimit: 80000,
  });
  assert.equal(shortfall.availableBudget, -5000);
  assert.equal(shortfall.isOverBudget, true);
  assert.equal(shortfall.overBudgetAmount, 5000);
  assert.equal(shortfall.reservedSavings, -20000);
  assert.equal(shortfall.hasBudgetShortfall, true);
  assert.equal(shortfall.budgetShortfallAmount, 20000);
});

test("analytics currentMonthBudgetPlan isolates current month and avoids category budget double-counting", () => {
  const ref = new Date(Date.UTC(2026, 11, 24, 12, 0, 0));
  const analytics = buildAnalyticsData(
    [
      {
        id: "nov-inc",
        type: "income",
        amount: 150000,
        currency: "INR",
        description: "Nov Salary",
        merchant: null,
        transaction_date: "2026-11-01",
        payment_method: "bank",
        category: null,
      },
      {
        id: "dec-inc",
        type: "income",
        amount: 250000,
        currency: "INR",
        description: "Dec Income",
        merchant: null,
        transaction_date: "2026-12-01",
        payment_method: "bank",
        category: null,
      },
      {
        id: "dec-exp",
        type: "expense",
        amount: 200,
        currency: "INR",
        description: "Dec Expense",
        merchant: null,
        transaction_date: "2026-12-24",
        payment_method: "upi",
        category: { id: "c1", name: "Food", color: "#f97316", icon: "utensils" },
      },
      // Duplicate ID must not be counted twice
      {
        id: "dec-exp",
        type: "expense",
        amount: 200,
        currency: "INR",
        description: "Dec Expense",
        merchant: null,
        transaction_date: "2026-12-24",
        payment_method: "upi",
        category: { id: "c1", name: "Food", color: "#f97316", icon: "utensils" },
      },
    ],
    "6m",
    ref,
    undefined,
    80000
  );

  assert.equal(analytics.currentMonthBudgetPlan.monthlyIncome, 250000);
  assert.equal(analytics.currentMonthBudgetPlan.monthlyExpenses, 200);
  assert.equal(analytics.currentMonthBudgetPlan.availableBudget, 79800);
  assert.equal(analytics.currentMonthBudgetPlan.reservedSavings, 170000);

  // Category budget limit does not double-count expenses against overall budget
  const budgetList = computeBudgetProgressList(
    [
      {
        id: "b-overall",
        category_id: null,
        month: "2026-12-01",
        limit_amount: 80000,
        alert_threshold_pct: 80,
        category: null,
      },
      {
        id: "b-food",
        category_id: "c1",
        month: "2026-12-01",
        limit_amount: 10000,
        alert_threshold_pct: 80,
        category: { id: "c1", name: "Food", color: "#f97316" },
      },
    ],
    [
      { id: "dec-exp", category_id: "c1", amount: 200, type: "expense" },
      { id: "dec-exp", category_id: "c1", amount: 200, type: "expense" },
    ]
  );
  assert.equal(budgetList.totalMonthlySpent, 200);
  assert.equal(budgetList.overallBudget?.remaining_amount, 79800);
  assert.equal(budgetList.categoryBudgets[0]?.remaining_amount, 9800);
});
