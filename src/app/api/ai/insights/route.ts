import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { resolveApiAuthContext } from "@/lib/supabase/api-auth";
import { resolveWorkspaceCurrency } from "@/lib/utils";
import {
  aggregateExpensesByCategory,
  getLocalIsoDate,
  localCalendarAsUtcDate,
  normalizeTransactions,
  parseAmount,
  type RawDashboardTransactionRow,
} from "@/lib/finance/summary";
import { estimateMonthlyEquivalent } from "@/lib/finance/bills";
import {
  classifyGeminiError,
  generateSpendingInsights,
  isGeminiApiConfigured,
} from "@/lib/gemini/insights";
import { uuidSchema } from "@/lib/validations/transaction";

const generateRequestSchema = z.object({
  periodDays: z.union([z.literal(30), z.literal(60), z.literal(90)]).default(30),
  workspaceId: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const auth = await resolveApiAuthContext(
    request,
    searchParams.get("workspaceId")
  );
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await auth.supabase
    .from("ai_insights")
    .select("*")
    .eq("workspace_id", auth.activeWorkspace.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json(
      { error: "Unable to load saved AI insights." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    insights: data ?? [],
    workspaceId: auth.activeWorkspace.id,
    workspaceName: auth.activeWorkspace.name,
    geminiConfigured: isGeminiApiConfigured(),
  });
}

export async function POST(request: NextRequest) {
  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsedBody = generateRequestSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: "Invalid period selection." },
      { status: 400 }
    );
  }

  const auth = await resolveApiAuthContext(
    request,
    parsedBody.data.workspaceId
  );
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (auth.activeWorkspace.role === "viewer") {
    return NextResponse.json(
      { error: "Viewers cannot generate new AI insights." },
      { status: 403 }
    );
  }

  if (!isGeminiApiConfigured()) {
    return NextResponse.json(
      {
        error:
          "Google Gemini API key is not configured on the backend server. Configure GEMINI_API_KEY in server environment variables to enable AI insights.",
      },
      { status: 503 }
    );
  }

  const endIst = localCalendarAsUtcDate();
  const startIst = new Date(
    endIst.getTime() - parsedBody.data.periodDays * 24 * 60 * 60 * 1000
  );
  const periodStart = getLocalIsoDate(startIst);
  const periodEnd = getLocalIsoDate(endIst);

  const AI_TX_BATCH_SIZE = 1000;
  const AI_TX_MAX_BATCHES = 20;
  const rawTxRows: RawDashboardTransactionRow[] = [];
  let txLoadError: unknown = null;

  const billsPromise = auth.supabase
    .from("bills_subscriptions")
    .select("amount, frequency, status")
    .eq("workspace_id", auth.activeWorkspace.id)
    .eq("status", "active");

  for (let batch = 0; batch < AI_TX_MAX_BATCHES; batch += 1) {
    const from = batch * AI_TX_BATCH_SIZE;
    const to = from + AI_TX_BATCH_SIZE - 1;
    const txRes = await auth.supabase
      .from("transactions")
      .select(
        "id, type, amount, currency, description, merchant, transaction_date, payment_method, category:categories(id, name, color, icon)"
      )
      .eq("workspace_id", auth.activeWorkspace.id)
      .gte("transaction_date", periodStart)
      .lte("transaction_date", periodEnd)
      .order("transaction_date", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (txRes.error) {
      txLoadError = txRes.error;
      break;
    }

    const chunk = (txRes.data ?? []) as unknown as RawDashboardTransactionRow[];
    rawTxRows.push(...chunk);
    if (chunk.length < AI_TX_BATCH_SIZE) {
      break;
    }
  }

  const billsRes = await billsPromise;

  if (txLoadError) {
    return NextResponse.json(
      { error: "Unable to read workspace transactions for analysis." },
      { status: 500 }
    );
  }

  const normalized = normalizeTransactions(rawTxRows);

  // Reject empty-period requests before reserving quota so failed pre-checks never burn usage.
  if (normalized.length === 0) {
    return NextResponse.json(
      {
        error:
          "Add at least one transaction during this period before generating AI spending insights.",
      },
      { status: 400 }
    );
  }

  const { data: reserveData, error: reserveError } = await auth.supabase.rpc(
    "reserve_ai_insight_quota",
    {
      p_workspace_id: auth.activeWorkspace.id,
      p_period_days: parsedBody.data.periodDays,
    }
  );

  const reservation = Array.isArray(reserveData) ? reserveData[0] : reserveData;

  if (reserveError || !reservation) {
    return NextResponse.json(
      { error: "Unable to verify AI rate limit right now. Please try again." },
      { status: 503 }
    );
  }

  if (!reservation.allowed || !reservation.event_id) {
    const retrySeconds = Math.max(1, reservation.retry_after_seconds || 30);
    return NextResponse.json(
      {
        error:
          reservation.reason ??
          "Rate limit exceeded. Please wait before generating another insight.",
        retryAfterSeconds: retrySeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retrySeconds),
        },
      }
    );
  }

  let totalIncome = 0;
  let totalExpenses = 0;
  for (const tx of normalized) {
    if (tx.type === "income") totalIncome += tx.amount;
    else totalExpenses += tx.amount;
  }

  const categories = aggregateExpensesByCategory(normalized);
  let recurringEstimate = 0;
  for (const b of billsRes.data ?? []) {
    recurringEstimate += estimateMonthlyEquivalent(
      parseAmount(b.amount),
      b.frequency
    );
  }

  async function finalizeUsage(status: "succeeded" | "failed") {
    if (!reservation?.event_id) return;
    try {
      await auth!.supabase.rpc("finalize_ai_usage_event", {
        p_event_id: reservation.event_id,
        p_status: status,
      });
    } catch {
      // Best-effort finalization; stale 'reserved' entries expire after 5 minutes in SQL
    }
  }

  try {
    const generated = await generateSpendingInsights({
      workspaceName: auth.activeWorkspace.name,
      workspaceType: auth.activeWorkspace.type,
      currency: resolveWorkspaceCurrency(auth.activeWorkspace.currency),
      periodStart,
      periodEnd,
      totalIncome: Math.round(totalIncome * 100) / 100,
      totalExpenses: Math.round(totalExpenses * 100) / 100,
      netSavings: Math.round((totalIncome - totalExpenses) * 100) / 100,
      transactionCount: normalized.length,
      topCategories: categories.slice(0, 6).map((c) => ({
        name: c.name,
        amount: c.amount,
        sharePct: c.percentage,
        count: c.count,
      })),
      monthlyRecurringBillsEstimate: Math.round(recurringEstimate * 100) / 100,
    });

    const { data: saved, error: saveError } = await auth.supabase
      .from("ai_insights")
      .insert({
        workspace_id: auth.activeWorkspace.id,
        requested_by: auth.userId,
        period_start: periodStart,
        period_end: periodEnd,
        summary: generated.summary,
        recommendations: generated.recommendations,
        model: generated.model,
      })
      .select("*")
      .single();

    await finalizeUsage("succeeded");

    if (saveError || !saved) {
      return NextResponse.json(
        { error: "Generated insights could not be saved." },
        { status: 500 }
      );
    }

    return NextResponse.json({ insight: saved }, { status: 201 });
  } catch (err) {
    await finalizeUsage("failed");
    const classified = classifyGeminiError(err);
    console.error("[AI_INSIGHTS_ERROR]", {
      category: classified.category,
      statusCode: classified.statusCode,
      upstreamStatus: classified.upstreamStatus ?? null,
    });
    return NextResponse.json(
      { error: classified.message },
      { status: classified.statusCode }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id || !uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid insight ID." }, { status: 400 });
  }

  const auth = await resolveApiAuthContext(
    request,
    searchParams.get("workspaceId")
  );
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { error } = await auth.supabase
    .from("ai_insights")
    .delete()
    .eq("id", id)
    .eq("workspace_id", auth.activeWorkspace.id);

  if (error) {
    return NextResponse.json(
      { error: "Unable to delete insight." },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true });
}
