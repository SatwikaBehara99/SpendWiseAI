import type { AiUsageStatus } from "../../types/database";

export const AI_INSIGHT_COOLDOWN_SECONDS = 30;
export const AI_INSIGHT_USER_HOURLY_LIMIT = 5;
export const AI_INSIGHT_FAILURE_HOURLY_LIMIT = 5;
export const AI_INSIGHT_WORKSPACE_DAILY_LIMIT = 10;
export const AI_USAGE_RESERVATION_TTL_MS = 5 * 60 * 1000;

export interface AiInsightRateLimitResult {
  allowed: boolean;
  retryAfterSeconds?: number;
  message?: string;
}

export interface AiUsageEventRecord {
  id: string;
  workspace_id: string;
  user_id: string;
  status: AiUsageStatus;
  period_days: 30 | 60 | 90;
  created_at_ms: number;
  completed_at_ms?: number | null;
}

function parseTimestampMs(isoTimestamps: readonly string[]): number[] {
  const parsed: number[] = [];
  for (const ts of isoTimestamps) {
    const ms = Date.parse(ts);
    if (Number.isFinite(ms)) {
      parsed.push(ms);
    }
  }
  return parsed.sort((a, b) => b - a);
}

/**
 * Evaluates rolling cooldown, per-user hourly, and per-workspace daily limits
 * across active usage timestamps.
 */
export function evaluateAiInsightRateLimit(params: {
  userRecentTimestamps: readonly string[];
  workspaceRecentTimestamps: readonly string[];
  nowMs?: number;
}): AiInsightRateLimitResult {
  const now = params.nowMs ?? Date.now();
  const oneHourMs = 60 * 60 * 1000;
  const oneDayMs = 24 * 60 * 60 * 1000;
  const cooldownMs = AI_INSIGHT_COOLDOWN_SECONDS * 1000;

  const userTimes = parseTimestampMs(params.userRecentTimestamps);
  const workspaceTimes = parseTimestampMs(params.workspaceRecentTimestamps);

  const latestUserMs = userTimes[0];
  if (latestUserMs !== undefined && now - latestUserMs < cooldownMs) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((cooldownMs - (now - latestUserMs)) / 1000)
    );
    return {
      allowed: false,
      retryAfterSeconds,
      message: `Please wait ${retryAfterSeconds}s before generating another AI insight.`,
    };
  }

  const userLastHour = userTimes.filter((ms) => now - ms < oneHourMs);
  if (userLastHour.length >= AI_INSIGHT_USER_HOURLY_LIMIT) {
    const oldestInHour = userLastHour[userLastHour.length - 1];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oneHourMs - (now - oldestInHour)) / 1000)
    );
    return {
      allowed: false,
      retryAfterSeconds,
      message: `Hourly AI insight limit (${AI_INSIGHT_USER_HOURLY_LIMIT}/hour) reached. Try again later.`,
    };
  }

  const workspaceLastDay = workspaceTimes.filter((ms) => now - ms < oneDayMs);
  if (workspaceLastDay.length >= AI_INSIGHT_WORKSPACE_DAILY_LIMIT) {
    const oldestInDay = workspaceLastDay[workspaceLastDay.length - 1];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oneDayMs - (now - oldestInDay)) / 1000)
    );
    return {
      allowed: false,
      retryAfterSeconds,
      message: `Daily workspace AI insight limit (${AI_INSIGHT_WORKSPACE_DAILY_LIMIT}/day) reached. Try again tomorrow.`,
    };
  }

  return { allowed: true };
}

/**
 * Mirrors the exact PostgreSQL `reserve_ai_insight_quota` and
 * `finalize_ai_usage_event` semantics on an isolated append-only event ledger
 * for deterministic unit and concurrency verification.
 */
export class AiUsageQuotaLedger {
  private readonly events: AiUsageEventRecord[] = [];
  private readonly memberships = new Map<string, "owner" | "admin" | "member" | "viewer">();
  private seq = 0;

  grantMembership(
    userId: string,
    workspaceId: string,
    role: "owner" | "admin" | "member" | "viewer"
  ) {
    this.memberships.set(`${userId}:${workspaceId}`, role);
  }

  private isActiveSlot(ev: AiUsageEventRecord, nowMs: number): boolean {
    return (
      ev.status === "succeeded" ||
      (ev.status === "reserved" &&
        nowMs - ev.created_at_ms < AI_USAGE_RESERVATION_TTL_MS)
    );
  }

  reserve(params: {
    authUserId: string | null;
    workspaceId: string;
    periodDays: 30 | 60 | 90;
    nowMs: number;
  }): {
    allowed: boolean;
    eventId: string | null;
    retryAfterSeconds: number;
    reason: string | null;
  } {
    if (!params.authUserId) {
      throw new Error("Authentication required");
    }

    const role = this.memberships.get(
      `${params.authUserId}:${params.workspaceId}`
    );
    if (!role || role === "viewer") {
      throw new Error("Forbidden: insufficient workspace permissions");
    }

    const cooldownMs = AI_INSIGHT_COOLDOWN_SECONDS * 1000;
    const oneHourMs = 60 * 60 * 1000;
    const oneDayMs = 24 * 60 * 60 * 1000;

    // 1. 30-second cooldown across succeeded, failed, and active reserved
    const recentUserAny = this.events
      .filter(
        (e) =>
          e.user_id === params.authUserId &&
          params.nowMs - e.created_at_ms < cooldownMs &&
          (e.status === "succeeded" ||
            e.status === "failed" ||
            (e.status === "reserved" &&
              params.nowMs - e.created_at_ms < AI_USAGE_RESERVATION_TTL_MS))
      )
      .sort((a, b) => b.created_at_ms - a.created_at_ms);

    if (recentUserAny.length > 0) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(
          (recentUserAny[0].created_at_ms + cooldownMs - params.nowMs) / 1000
        )
      );
      return {
        allowed: false,
        eventId: null,
        retryAfterSeconds,
        reason: `Please wait ${retryAfterSeconds}s before generating another AI insight.`,
      };
    }

    // 2. Hourly failed attempt cap
    const recentFailures = this.events
      .filter(
        (e) =>
          e.user_id === params.authUserId &&
          e.status === "failed" &&
          params.nowMs - e.created_at_ms < oneHourMs
      )
      .sort((a, b) => a.created_at_ms - b.created_at_ms);

    if (recentFailures.length >= AI_INSIGHT_FAILURE_HOURLY_LIMIT) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(
          (recentFailures[0].created_at_ms + oneHourMs - params.nowMs) / 1000
        )
      );
      return {
        allowed: false,
        eventId: null,
        retryAfterSeconds,
        reason: "Too many failed AI insight attempts. Please try again later.",
      };
    }

    // 3. Hourly per-user active/succeeded quota
    const userHourly = this.events
      .filter(
        (e) =>
          e.user_id === params.authUserId &&
          params.nowMs - e.created_at_ms < oneHourMs &&
          this.isActiveSlot(e, params.nowMs)
      )
      .sort((a, b) => a.created_at_ms - b.created_at_ms);

    if (userHourly.length >= AI_INSIGHT_USER_HOURLY_LIMIT) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((userHourly[0].created_at_ms + oneHourMs - params.nowMs) / 1000)
      );
      return {
        allowed: false,
        eventId: null,
        retryAfterSeconds,
        reason: "Hourly AI insight limit (5/hour) reached. Try again later.",
      };
    }

    // 4. Daily per-workspace active/succeeded quota
    const wsDaily = this.events
      .filter(
        (e) =>
          e.workspace_id === params.workspaceId &&
          params.nowMs - e.created_at_ms < oneDayMs &&
          this.isActiveSlot(e, params.nowMs)
      )
      .sort((a, b) => a.created_at_ms - b.created_at_ms);

    if (wsDaily.length >= AI_INSIGHT_WORKSPACE_DAILY_LIMIT) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((wsDaily[0].created_at_ms + oneDayMs - params.nowMs) / 1000)
      );
      return {
        allowed: false,
        eventId: null,
        retryAfterSeconds,
        reason:
          "Daily workspace AI insight limit (10/day) reached. Try again tomorrow.",
      };
    }

    this.seq += 1;
    const eventId = `evt-${this.seq}`;
    this.events.push({
      id: eventId,
      workspace_id: params.workspaceId,
      user_id: params.authUserId,
      status: "reserved",
      period_days: params.periodDays,
      created_at_ms: params.nowMs,
    });

    return {
      allowed: true,
      eventId,
      retryAfterSeconds: 0,
      reason: null,
    };
  }

  finalize(params: {
    authUserId: string | null;
    eventId: string;
    status: "succeeded" | "failed";
    nowMs: number;
  }): boolean {
    if (!params.authUserId) {
      throw new Error("Authentication required");
    }
    const target = this.events.find(
      (e) =>
        e.id === params.eventId &&
        e.user_id === params.authUserId &&
        e.status === "reserved"
    );
    if (!target) {
      return false;
    }
    target.status = params.status;
    target.completed_at_ms = params.nowMs;
    return true;
  }

  // Simulates RLS-enforced append-only restriction: users cannot delete/update usage rows.
  directClientDeleteAttempt(): { permitted: false; error: string } {
    return {
      permitted: false,
      error: "permission denied for table ai_usage_events",
    };
  }

  getAllEvents(): ReadonlyArray<AiUsageEventRecord> {
    return this.events;
  }
}
