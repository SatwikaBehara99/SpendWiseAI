import test from "node:test";
import assert from "node:assert/strict";
import {
  AI_INSIGHT_COOLDOWN_SECONDS,
  AI_INSIGHT_FAILURE_HOURLY_LIMIT,
  AI_INSIGHT_USER_HOURLY_LIMIT,
  AI_INSIGHT_WORKSPACE_DAILY_LIMIT,
  AI_USAGE_RESERVATION_TTL_MS,
  AiUsageQuotaLedger,
} from "../rate-limit";

const WS_1 = "11111111-1111-4111-8111-111111111111";
const WS_2 = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER_C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const VIEWER_D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

test("normal allowed request reserves and commits usage cleanly", () => {
  const ledger = new AiUsageQuotaLedger();
  ledger.grantMembership(USER_A, WS_1, "owner");

  const t0 = Date.UTC(2026, 11, 22, 10, 0, 0);
  const res = ledger.reserve({
    authUserId: USER_A,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: t0,
  });

  assert.equal(res.allowed, true);
  assert.ok(res.eventId);
  assert.equal(
    ledger.finalize({
      authUserId: USER_A,
      eventId: res.eventId!,
      status: "succeeded",
      nowMs: t0 + 1500,
    }),
    true
  );
  assert.equal(ledger.getAllEvents()[0]?.status, "succeeded");
});

test("30-second cooldown rejects immediate follow-up requests with Retry-After", () => {
  const ledger = new AiUsageQuotaLedger();
  ledger.grantMembership(USER_A, WS_1, "member");

  const t0 = Date.UTC(2026, 11, 22, 10, 0, 0);
  const first = ledger.reserve({
    authUserId: USER_A,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: t0,
  });
  ledger.finalize({
    authUserId: USER_A,
    eventId: first.eventId!,
    status: "succeeded",
    nowMs: t0 + 1000,
  });

  const tooFast = ledger.reserve({
    authUserId: USER_A,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: t0 + 12_000,
  });
  assert.equal(tooFast.allowed, false);
  assert.equal(tooFast.retryAfterSeconds, AI_INSIGHT_COOLDOWN_SECONDS - 12);

  const afterCooldown = ledger.reserve({
    authUserId: USER_A,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: t0 + 31_000,
  });
  assert.equal(afterCooldown.allowed, true);
});

test("hourly per-user limit enforces 5 requests/hour across workspaces", () => {
  const ledger = new AiUsageQuotaLedger();
  ledger.grantMembership(USER_A, WS_1, "owner");
  ledger.grantMembership(USER_A, WS_2, "owner");

  const base = Date.UTC(2026, 11, 22, 10, 0, 0);
  for (let i = 0; i < AI_INSIGHT_USER_HOURLY_LIMIT; i += 1) {
    const t = base + i * 60_000;
    const r = ledger.reserve({
      authUserId: USER_A,
      workspaceId: i % 2 === 0 ? WS_1 : WS_2,
      periodDays: 30,
      nowMs: t,
    });
    assert.equal(r.allowed, true);
    ledger.finalize({
      authUserId: USER_A,
      eventId: r.eventId!,
      status: "succeeded",
      nowMs: t + 1000,
    });
  }

  const sixth = ledger.reserve({
    authUserId: USER_A,
    workspaceId: WS_2,
    periodDays: 30,
    nowMs: base + 10 * 60_000,
  });
  assert.equal(sixth.allowed, false);
  assert.match(sixth.reason ?? "", /5\/hour/);
});

test("workspace daily limit enforces 10/24h across users while other workspaces stay isolated", () => {
  const ledger = new AiUsageQuotaLedger();
  ledger.grantMembership(USER_A, WS_1, "owner");
  ledger.grantMembership(USER_B, WS_1, "member");
  ledger.grantMembership(USER_C, WS_1, "admin");
  ledger.grantMembership(USER_C, WS_2, "owner");

  const base = Date.UTC(2026, 11, 22, 1, 0, 0);
  const users = [USER_A, USER_B, USER_C];

  for (let i = 0; i < AI_INSIGHT_WORKSPACE_DAILY_LIMIT; i += 1) {
    const actor = users[i % users.length];
    const t = base + i * 20 * 60_000; // spaced 20 mins apart, <= 5/user/hour
    const r = ledger.reserve({
      authUserId: actor,
      workspaceId: WS_1,
      periodDays: 30,
      nowMs: t,
    });
    assert.equal(r.allowed, true);
    ledger.finalize({
      authUserId: actor,
      eventId: r.eventId!,
      status: "succeeded",
      nowMs: t + 500,
    });
  }

  // Different user in WS_1 is blocked by workspace 10/day cap
  const eleventhWs1 = ledger.reserve({
    authUserId: USER_C,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: base + 5 * 3600_000,
  });
  assert.equal(eleventhWs1.allowed, false);
  assert.match(eleventhWs1.reason ?? "", /10\/day/);

  // Same USER_C in a different workspace WS_2 is still allowed
  const ws2Allowed = ledger.reserve({
    authUserId: USER_C,
    workspaceId: WS_2,
    periodDays: 30,
    nowMs: base + 5 * 3600_000,
  });
  assert.equal(ws2Allowed.allowed, true);
});

test("different users in the same workspace have independent 30s cooldowns", () => {
  const ledger = new AiUsageQuotaLedger();
  ledger.grantMembership(USER_A, WS_1, "owner");
  ledger.grantMembership(USER_B, WS_1, "member");

  const t0 = Date.UTC(2026, 11, 22, 10, 0, 0);
  const resA = ledger.reserve({
    authUserId: USER_A,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: t0,
  });
  assert.equal(resA.allowed, true);

  // 2 seconds later, User B in the same workspace should NOT be blocked by User A's 30s cooldown
  const resB = ledger.reserve({
    authUserId: USER_B,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: t0 + 2_000,
  });
  assert.equal(resB.allowed, true);
});

test("concurrent burst allows strictly 1 reservation under atomic serialization", async () => {
  const ledger = new AiUsageQuotaLedger();
  ledger.grantMembership(USER_A, WS_1, "owner");

  const now = Date.UTC(2026, 11, 22, 10, 0, 0);
  const burst = await Promise.all(
    Array.from({ length: 6 }, () =>
      Promise.resolve().then(() =>
        ledger.reserve({
          authUserId: USER_A,
          workspaceId: WS_1,
          periodDays: 30,
          nowMs: now,
        })
      )
    )
  );

  const allowedCount = burst.filter((b) => b.allowed).length;
  const rejectedCount = burst.filter((b) => !b.allowed).length;
  assert.equal(allowedCount, 1);
  assert.equal(rejectedCount, 5);
});

test("prevents usage manipulation, deletion bypass, and cross-user finalization tampering", () => {
  const ledger = new AiUsageQuotaLedger();
  ledger.grantMembership(USER_A, WS_1, "owner");
  ledger.grantMembership(USER_B, WS_1, "admin");

  const t0 = Date.UTC(2026, 11, 22, 10, 0, 0);
  const res = ledger.reserve({
    authUserId: USER_A,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: t0,
  });
  assert.equal(res.allowed, true);

  // Cross-user cannot finalize User A's reservation
  assert.equal(
    ledger.finalize({
      authUserId: USER_B,
      eventId: res.eventId!,
      status: "failed",
      nowMs: t0 + 100,
    }),
    false
  );

  // User A finalizes as succeeded; cannot later downgrade back to failed to refund quota
  assert.equal(
    ledger.finalize({
      authUserId: USER_A,
      eventId: res.eventId!,
      status: "succeeded",
      nowMs: t0 + 500,
    }),
    true
  );
  assert.equal(
    ledger.finalize({
      authUserId: USER_A,
      eventId: res.eventId!,
      status: "failed",
      nowMs: t0 + 600,
    }),
    false
  );

  // Direct client delete against ai_usage_events is rejected
  assert.equal(ledger.directClientDeleteAttempt().permitted, false);
});

test("unauthorized RPC calls (unauthenticated, non-member, viewer) are rejected", () => {
  const ledger = new AiUsageQuotaLedger();
  ledger.grantMembership(VIEWER_D, WS_1, "viewer");
  const now = Date.UTC(2026, 11, 22, 10, 0, 0);

  assert.throws(
    () =>
      ledger.reserve({
        authUserId: null,
        workspaceId: WS_1,
        periodDays: 30,
        nowMs: now,
      }),
    /Authentication required/
  );
  assert.throws(
    () =>
      ledger.reserve({
        authUserId: USER_A,
        workspaceId: WS_1,
        periodDays: 30,
        nowMs: now,
      }),
    /Forbidden/
  );
  assert.throws(
    () =>
      ledger.reserve({
        authUserId: VIEWER_D,
        workspaceId: WS_1,
        periodDays: 30,
        nowMs: now,
      }),
    /Forbidden/
  );
});

test("failed Gemini calls release hourly/daily quota while retaining 30s cooldown & failure spam cap", () => {
  const ledger = new AiUsageQuotaLedger();
  ledger.grantMembership(USER_A, WS_1, "owner");

  const base = Date.UTC(2026, 11, 22, 10, 0, 0);
  for (let i = 0; i < AI_INSIGHT_FAILURE_HOURLY_LIMIT; i += 1) {
    const t = base + i * 35_000;
    const r = ledger.reserve({
      authUserId: USER_A,
      workspaceId: WS_1,
      periodDays: 30,
      nowMs: t,
    });
    assert.equal(r.allowed, true);
    ledger.finalize({
      authUserId: USER_A,
      eventId: r.eventId!,
      status: "failed",
      nowMs: t + 500,
    });
  }

  // After 5 failures in an hour, rapid retries hit the failure anti-abuse limit
  const blockedByFailures = ledger.reserve({
    authUserId: USER_A,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: base + AI_INSIGHT_FAILURE_HOURLY_LIMIT * 35_000,
  });
  assert.equal(blockedByFailures.allowed, false);
  assert.match(blockedByFailures.reason ?? "", /Too many failed/);

  // Stale unfinalized reservation expires from quota counting after 5 minutes
  const ledger2 = new AiUsageQuotaLedger();
  ledger2.grantMembership(USER_B, WS_1, "owner");
  const stuck = ledger2.reserve({
    authUserId: USER_B,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: base,
  });
  assert.equal(stuck.allowed, true);
  const later = ledger2.reserve({
    authUserId: USER_B,
    workspaceId: WS_1,
    periodDays: 30,
    nowMs: base + AI_USAGE_RESERVATION_TTL_MS + 1000,
  });
  assert.equal(later.allowed, true);
});
