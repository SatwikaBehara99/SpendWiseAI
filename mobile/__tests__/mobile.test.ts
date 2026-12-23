import test from "node:test";
import assert from "node:assert/strict";
import {
  formatCurrency,
  formatShortDate,
  resolveWorkspaceCurrency,
} from "../src/lib/currency";
import {
  buildReceiptStoragePath,
  isReceiptPathValidForWorkspace,
} from "../../src/lib/finance/receipts";
import { computeBudgetProgressList } from "../../src/lib/finance/budgets-math";
import { computeNextDueDate } from "../../src/lib/finance/bills-math";
import { getApiBaseUrl, isWebApiConfigured } from "../src/lib/api-config";
import { cleanupStaleCsvExports } from "../src/lib/csv-cleanup";
import {
  ANDROID_AUTH_CALLBACK_URL,
  ANDROID_RESET_CALLBACK_URL,
  isValidAuthCallbackUrl,
  parseAuthDeepLink,
} from "../src/lib/auth-redirect";
import { signUpSchema } from "../../src/lib/validations/auth";
import { isUserEmailVerified } from "../../src/lib/auth/routes";
import { mapAuthErrorMessage } from "../../src/lib/auth/errors";

test("mobile INR currency formatter and fallback work identically to web", () => {
  assert.equal(resolveWorkspaceCurrency(undefined, undefined), "INR");
  assert.equal(resolveWorkspaceCurrency("USD", "INR"), "INR");
  assert.equal(resolveWorkspaceCurrency("GBP", "INR"), "GBP");

  assert.equal(formatCurrency(50000), "₹50,000.00");
  assert.equal(formatCurrency(123456.78, "USD"), "₹1,23,456.78");
  assert.equal(formatShortDate("2026-12-15"), "15 Dec 2026");
});

test("mobile shares receipt path builder and budget/bill math without duplication", () => {
  const wsId = "11111111-1111-4111-8111-111111111111";
  const userId = "22222222-2222-4222-8222-222222222222";
  const receiptPath = buildReceiptStoragePath(wsId, userId, "bill photo.jpg");
  assert.equal(isReceiptPathValidForWorkspace(receiptPath, wsId), true);

  const budgetResult = computeBudgetProgressList(
    [
      {
        id: "b1",
        category_id: null,
        month: "2026-12-01",
        limit_amount: 10000,
        alert_threshold_pct: 80,
        category: null,
      },
    ],
    [{ category_id: null, amount: 8500 }]
  );
  assert.equal(budgetResult.overallBudget?.status, "warning");
  assert.equal(budgetResult.overallBudget?.remaining_amount, 1500);

  assert.equal(computeNextDueDate("2026-01-31", "monthly"), "2026-02-28");
});

test("EXPO_PUBLIC_API_URL enforces HTTPS in production and allows local dev URLs only in dev", () => {
  assert.equal(isWebApiConfigured(undefined, false), false);
  assert.equal(isWebApiConfigured("", false), false);
  assert.equal(
    isWebApiConfigured("https://your-vercel-domain.vercel.app", false),
    false
  );
  assert.equal(isWebApiConfigured("http://spendwise.example.com", false), false);
  assert.equal(isWebApiConfigured("https://localhost:3000", false), false);
  assert.equal(isWebApiConfigured("http://10.0.2.2:3000", false), false);
  assert.equal(getApiBaseUrl(undefined, false), null);

  assert.equal(isWebApiConfigured("http://10.0.2.2:3000", true), true);
  assert.equal(isWebApiConfigured("https://spendwise.vercel.app/", false), true);
  assert.equal(
    getApiBaseUrl("https://spendwise.vercel.app/", false),
    "https://spendwise.vercel.app"
  );
});

test("Android auth redirect parser validates scheme/path and rejects implicit #access_token URLs", () => {
  assert.equal(ANDROID_AUTH_CALLBACK_URL, "spendwise://auth/callback");
  assert.equal(
    ANDROID_RESET_CALLBACK_URL,
    "spendwise://auth/callback?type=recovery"
  );
  assert.equal(isValidAuthCallbackUrl("spendwise://auth/callback?code=1"), true);
  assert.equal(isValidAuthCallbackUrl("spendwise:///auth/callback?code=1"), true);
  assert.equal(isValidAuthCallbackUrl("https://evil.example/auth/callback?code=1"), false);
  assert.equal(isValidAuthCallbackUrl("spendwise://other/screen?code=1"), false);

  assert.deepEqual(
    parseAuthDeepLink("spendwise://auth/callback?code=abc-123"),
    { code: "abc-123" }
  );
  assert.deepEqual(
    parseAuthDeepLink(
      "spendwise://auth/callback?token_hash=hash-xyz&type=recovery"
    ),
    { tokenHash: "hash-xyz", type: "recovery" }
  );
  assert.deepEqual(
    parseAuthDeepLink(
      "spendwise:///auth/callback?type=recovery#access_token=tok&refresh_token=ref"
    ),
    {
      error: "unsupported_implicit_flow",
      errorDescription:
        "Legacy URL token fragments are disabled. Request a fresh verification link and open it directly.",
    }
  );
  assert.deepEqual(
    parseAuthDeepLink(
      "spendwise://auth/callback?error=access_denied&error_description=Email+link+is+invalid+or+has+expired"
    ),
    {
      error: "access_denied",
      errorDescription: "Email link is invalid or has expired",
    }
  );
});

test("cleanupStaleCsvExports deletes only temporary SpendWise CSV files", async () => {
  const deletedUris: string[] = [];
  const count = await cleanupStaleCsvExports("file:///cache/", {
    readDirectoryAsync: async () => [
      "spendwise-transactions-1000.csv",
      "spendwise-transactions-2000.csv",
      "other-file.txt",
      "spendwise-image.jpg",
    ],
    deleteAsync: async (uri) => {
      deletedUris.push(uri);
    },
  });

  assert.equal(count, 2);
  assert.deepEqual(deletedUris, [
    "file:///cache/spendwise-transactions-1000.csv",
    "file:///cache/spendwise-transactions-2000.csv",
  ]);
});

test("mobile signup schema enforces password strength and confirmPassword matching", () => {
  const mismatch = signUpSchema.safeParse({
    fullName: "Aarav Sharma",
    email: "aarav@example.com",
    password: "Password123",
    confirmPassword: "Password124",
  });
  assert.equal(mismatch.success, false);

  const weak = signUpSchema.safeParse({
    fullName: "Aarav Sharma",
    email: "aarav@example.com",
    password: "weak",
    confirmPassword: "weak",
  });
  assert.equal(weak.success, false);

  const valid = signUpSchema.safeParse({
    fullName: "Aarav Sharma",
    email: "Aarav@Example.com",
    password: "Password123",
    confirmPassword: "Password123",
  });
  assert.equal(valid.success, true);
});

test("mobile enforces verified-email guard and accurate Supabase rate-limit copy", () => {
  assert.equal(isUserEmailVerified({ email_confirmed_at: null }), false);
  assert.equal(
    isUserEmailVerified({ email_confirmed_at: "2026-12-22T07:00:00Z" }),
    true
  );
  assert.match(
    mapAuthErrorMessage(
      "Email rate limit exceeded",
      "over_email_send_rate_limit"
    ),
    /wait up to an hour/i
  );
});

test("mobile budget isolation prevents overall duplicate confusion and category warnings never affect overall status", () => {
  const result = computeBudgetProgressList(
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
        id: "b-dining",
        category_id: "cat-dining",
        month: "2026-12-01",
        limit_amount: 25000,
        alert_threshold_pct: 80,
        category: { id: "cat-dining", name: "Dining Out", color: "#f97316" },
      },
    ],
    [{ category_id: "cat-dining", amount: 25500, type: "expense" }]
  );

  assert.equal(result.overallBudget?.status, "healthy");
  assert.equal(result.overallBudget?.remaining_amount, 74500);
  assert.equal(result.categoryBudgets[0]?.status, "exceeded");
  assert.equal(result.categoryBudgets[0]?.remaining_amount, -500);
});
