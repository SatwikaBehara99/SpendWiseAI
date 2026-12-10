import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFinancialDashboardSummary,
  parseAmount,
  type RawDashboardTransactionRow,
} from "../summary";

test("parseAmount safely handles numbers, numeric strings, and invalid inputs", () => {
  assert.equal(parseAmount(125.5), 125.5);
  assert.equal(parseAmount("1250.75"), 1250.75);
  assert.equal(parseAmount(null), 0);
  assert.equal(parseAmount(undefined), 0);
  assert.equal(parseAmount("not-a-number"), 0);
  assert.equal(parseAmount(Number.NaN), 0);
});

test("buildFinancialDashboardSummary handles empty state with zero fake totals", () => {
  const summary = buildFinancialDashboardSummary(
    [],
    new Date("2026-12-09T12:00:00Z")
  );

  assert.equal(summary.totalBalance, 0);
  assert.equal(summary.totalIncome, 0);
  assert.equal(summary.totalExpenses, 0);
  assert.equal(summary.monthlyIncome, 0);
  assert.equal(summary.monthlyExpenses, 0);
  assert.equal(summary.monthlySavings, 0);
  assert.equal(summary.monthlySavingsRatePct, null);
  assert.equal(summary.transactionCount, 0);
  assert.equal(summary.recentTransactions.length, 0);
  assert.equal(summary.expenseByCategoryCurrentMonth.length, 0);
  assert.equal(summary.expenseByCategoryAllTime.length, 0);
  assert.equal(summary.hasCashflowData, false);
  assert.equal(summary.monthlySeries.length, 6);
  assert.equal(summary.monthlySeries[0]?.monthKey, "2026-07");
  assert.equal(summary.monthlySeries[5]?.monthKey, "2026-12");
});

test("buildFinancialDashboardSummary computes accurate totals, category breakdown, and monthly series", () => {
  const rows: RawDashboardTransactionRow[] = [
    {
      id: "tx-1",
      type: "income",
      amount: "5000.00",
      currency: "INR",
      description: "December Salary",
      merchant: "Employer",
      transaction_date: "2026-12-01",
      payment_method: "bank",
      category: { id: "cat-sal", name: "Salary", color: "#10b981", icon: "briefcase" },
    },
    {
      id: "tx-2",
      type: "expense",
      amount: "1500.00",
      currency: "INR",
      description: "Monthly Rent",
      merchant: "Landlord",
      transaction_date: "2026-12-02",
      payment_method: "bank",
      category: { id: "cat-rent", name: "Housing & Rent", color: "#6366f1", icon: "home" },
    },
    {
      id: "tx-3",
      type: "expense",
      amount: 500,
      currency: "INR",
      description: "Weekly Groceries",
      merchant: "Market",
      transaction_date: "2026-12-05",
      payment_method: "card",
      category: [{ id: "cat-groc", name: "Groceries", color: "#f59e0b", icon: "shopping-cart" }],
    },
    {
      id: "tx-4",
      type: "expense",
      amount: 200,
      currency: "INR",
      description: "Uncategorized Item",
      merchant: null,
      transaction_date: "2026-11-18",
      payment_method: null,
      category: null,
    },
    {
      id: "tx-5",
      type: "income",
      amount: 1000,
      currency: "INR",
      description: "November Freelance",
      merchant: "Client",
      transaction_date: "2026-11-10",
      payment_method: "bank",
      category: { id: "cat-free", name: "Freelance", color: "#059669", icon: "laptop" },
    },
  ];

  const summary = buildFinancialDashboardSummary(
    rows,
    new Date("2026-12-09T12:00:00Z")
  );

  assert.equal(summary.totalIncome, 6000);
  assert.equal(summary.totalExpenses, 2200);
  assert.equal(summary.totalBalance, 3800);
  assert.equal(summary.monthlyIncome, 5000);
  assert.equal(summary.monthlyExpenses, 2000);
  assert.equal(summary.monthlySavings, 3000);
  assert.equal(summary.monthlySavingsRatePct, 60);
  assert.equal(summary.hasCashflowData, true);

  assert.equal(summary.expenseByCategoryCurrentMonth.length, 2);
  assert.equal(summary.expenseByCategoryCurrentMonth[0]?.name, "Housing & Rent");
  assert.equal(summary.expenseByCategoryCurrentMonth[0]?.percentage, 75);
  assert.equal(summary.expenseByCategoryCurrentMonth[1]?.name, "Groceries");
  assert.equal(summary.expenseByCategoryCurrentMonth[1]?.percentage, 25);

  assert.equal(summary.expenseByCategoryAllTime.length, 3);
  assert.equal(summary.expenseByCategoryAllTime[2]?.name, "Uncategorized");

  const nov = summary.monthlySeries.find((m) => m.monthKey === "2026-11");
  const dec = summary.monthlySeries.find((m) => m.monthKey === "2026-12");
  assert.deepEqual(nov, {
    monthKey: "2026-11",
    label: "Nov",
    fullLabel: "November 2026",
    income: 1000,
    expenses: 200,
    net: 800,
  });
  assert.deepEqual(dec, {
    monthKey: "2026-12",
    label: "Dec",
    fullLabel: "December 2026",
    income: 5000,
    expenses: 2000,
    net: 3000,
  });
});

test("buildFinancialDashboardSummary limits recentTransactions to 6 items", () => {
  const rows: RawDashboardTransactionRow[] = Array.from({ length: 9 }, (_, i) => ({
    id: `tx-${i + 1}`,
    type: "expense",
    amount: 10 + i,
    currency: "INR",
    description: `Expense ${i + 1}`,
    merchant: null,
    transaction_date: "2026-12-01",
    payment_method: null,
    category: null,
  }));

  const summary = buildFinancialDashboardSummary(
    rows,
    new Date("2026-12-09T12:00:00Z")
  );
  assert.equal(summary.transactionCount, 9);
  assert.equal(summary.recentTransactions.length, 6);
  assert.equal(summary.recentTransactions[0]?.id, "tx-1");
  assert.equal(summary.recentTransactions[5]?.id, "tx-6");
});
