import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidIsoDate,
  sanitizePostgrestSearch,
  transactionFilterSchema,
  transactionSchema,
} from "../transaction";

test("isValidIsoDate rejects malformed and impossible calendar dates", () => {
  assert.equal(isValidIsoDate("2026-12-09"), true);
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(isValidIsoDate("2026-02-29"), false);
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidIsoDate("12/09/2026"), false);
});

test("transactionSchema validates and normalizes income and expense entries", () => {
  const valid = transactionSchema.safeParse({
    title: "  Grocery Store  ",
    amount: "45.678",
    type: "expense",
    categoryId: "11111111-1111-4111-8111-111111111111",
    transactionDate: "2026-12-09",
    paymentMethod: "card",
    description: "  Weekly household groceries  ",
  });

  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.title, "Grocery Store");
    assert.equal(valid.data.amount, 45.68);
    assert.equal(valid.data.type, "expense");
    assert.equal(valid.data.categoryId, "11111111-1111-4111-8111-111111111111");
    assert.equal(valid.data.description, "Weekly household groceries");
  }

  const uncategorized = transactionSchema.safeParse({
    title: "Side Gig",
    amount: 200,
    type: "income",
    categoryId: "",
    transactionDate: "2026-12-09",
    paymentMethod: "",
    description: "",
  });

  assert.equal(uncategorized.success, true);
  if (uncategorized.success) {
    assert.equal(uncategorized.data.categoryId, null);
    assert.equal(uncategorized.data.paymentMethod, null);
    assert.equal(uncategorized.data.description, null);
  }
});

test("transactionSchema rejects invalid amount, title, date, and category UUID", () => {
  const invalid = transactionSchema.safeParse({
    title: "   ",
    amount: -10,
    type: "expense",
    categoryId: "not-a-uuid",
    transactionDate: "2026-02-30",
  });

  assert.equal(invalid.success, false);
  if (!invalid.success) {
    const errors = invalid.error.flatten().fieldErrors;
    assert.ok(errors.title?.[0]);
    assert.ok(errors.amount?.[0]);
    assert.ok(errors.categoryId?.[0]);
    assert.ok(errors.transactionDate?.[0]);
  }
});

test("transactionFilterSchema gracefully falls back on malformed query parameters", () => {
  const parsed = transactionFilterSchema.parse({
    q: "  coffee  ",
    type: "invalid-type",
    categoryId: "bad-id",
    from: "2026-99-99",
    to: "2026-12-09",
    page: "-3",
  });

  assert.equal(parsed.q, "coffee");
  assert.equal(parsed.type, "all");
  assert.equal(parsed.categoryId, "all");
  assert.equal(parsed.from, "");
  assert.equal(parsed.to, "2026-12-09");
  assert.equal(parsed.page, 1);
});

test("sanitizePostgrestSearch strips PostgREST filter operators", () => {
  assert.equal(
    sanitizePostgrestSearch("groceries,notes.ilike.%hack%()"),
    "groceries notes.ilike. hack"
  );
});
