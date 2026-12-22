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
import { buildCsvDocument, escapeCsvCell } from "../../csv";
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
