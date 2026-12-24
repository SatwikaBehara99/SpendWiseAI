import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { buildCsvDocument } from "@shared/lib/csv";
import { parseAmount } from "@shared/lib/finance/summary";
import type { AiInsightRow } from "@shared/types/database";
import { resolveWorkspaceCurrency } from "./currency";
import { getApiBaseUrl, isWebApiConfigured } from "./api-config";
import {
  cleanupStaleCsvExports,
  CSV_EXPORT_PREFIX,
} from "./csv-cleanup";
import { fetchAiInsightsList } from "./finance";
import { normalizeAiInsightRow } from "./insights-format";
import { getSupabaseClient } from "./supabase";

export { getApiBaseUrl, isWebApiConfigured };

async function getAccessToken(): Promise<string> {
  const supabase = getSupabaseClient();
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session) {
    throw new Error("Your session expired. Please sign in again.");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (session.expires_at && session.expires_at - nowSeconds < 60) {
    const {
      data: refreshed,
      error: refreshError,
    } = await supabase.auth.refreshSession();
    if (!refreshError && refreshed.session?.access_token) {
      return refreshed.session.access_token;
    }
  }

  if (!session.access_token) {
    throw new Error("Your session expired. Please sign in again.");
  }

  return session.access_token;
}

export async function fetchApiHealth(): Promise<{
  reachable: boolean;
  aiConfigured: boolean | null;
  error: string | null;
}> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    return {
      reachable: false,
      aiConfigured: false,
      error: "Backend API URL is not configured in this build.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(`${baseUrl}/api/health`, {
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        reachable: false,
        aiConfigured: null,
        error: `Backend health check returned HTTP ${response.status}.`,
      };
    }
    const payload = (await response.json().catch(() => ({}))) as {
      status?: string;
      aiConfigured?: boolean;
    };
    const ok = payload.status === "ok";
    return {
      reachable: ok,
      aiConfigured:
        typeof payload.aiConfigured === "boolean" ? payload.aiConfigured : null,
      error: ok ? null : "Unexpected backend health response.",
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "AbortError";
    return {
      reachable: false,
      aiConfigured: null,
      error: isTimeout
        ? "Backend health check timed out."
        : "Unable to reach the SpendWise AI backend server.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAiInsightsApi(workspaceId: string): Promise<{
  insights: AiInsightRow[];
  geminiConfigured: boolean | null;
  source: "api" | "supabase";
}> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    const direct = await fetchAiInsightsList(workspaceId);
    return {
      insights: direct.map(normalizeAiInsightRow),
      geminiConfigured: null,
      source: "supabase",
    };
  }

  const token = await getAccessToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  let response: Response;
  try {
    response = await fetch(
      `${baseUrl}/api/ai/insights?workspaceId=${encodeURIComponent(workspaceId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      }
    );
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        "Timed out while loading saved AI insights from the backend."
      );
    }
    throw new Error(
      "Unable to reach the SpendWise AI backend to load saved reports."
    );
  } finally {
    clearTimeout(timer);
  }

  const payload = (await response.json().catch(() => ({}))) as {
    insights?: AiInsightRow[];
    geminiConfigured?: boolean;
    error?: string;
  };

  if (!response.ok) {
    const message =
      payload.error ??
      (response.status === 401
        ? "Your session is no longer valid. Please sign out and sign in again."
        : `Unable to load saved AI insights (HTTP ${response.status}).`);
    throw new Error(message);
  }

  return {
    insights: (payload.insights ?? []).map(normalizeAiInsightRow),
    geminiConfigured:
      typeof payload.geminiConfigured === "boolean"
        ? payload.geminiConfigured
        : null,
    source: "api",
  };
}

export async function requestAiInsights(
  periodDays: 30 | 60 | 90,
  workspaceId: string
): Promise<AiInsightRow> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new Error(
      "AI Insights is unavailable until the Next.js web API is deployed and EXPO_PUBLIC_API_URL is configured."
    );
  }

  const token = await getAccessToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 28000);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/ai/insights`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ periodDays, workspaceId }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        "AI Insights request timed out. Please check your connection and try again."
      );
    }
    throw new Error(
      "Network error while reaching the SpendWise AI backend. Check your internet connection and try again."
    );
  } finally {
    clearTimeout(timer);
  }

  const payload = (await response.json().catch(() => ({}))) as {
    insight?: AiInsightRow;
    error?: string;
    retryAfterSeconds?: number;
  };

  if (!response.ok || !payload.insight) {
    const message =
      payload.error ??
      (response.status === 401
        ? "Your session is no longer valid. Please sign out and sign in again."
        : response.status === 429 && typeof payload.retryAfterSeconds === "number"
          ? `Please wait ${payload.retryAfterSeconds}s before generating another AI insight.`
          : response.status === 503
            ? "AI Insights is temporarily unavailable on the server (GEMINI_API_KEY missing or quota busy)."
            : `AI Insights request failed (${response.status}). Please try again.`);
    throw new Error(message);
  }

  return normalizeAiInsightRow(payload.insight);
}

export async function deleteAiInsightApi(
  insightId: string,
  workspaceId: string
): Promise<void> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from("ai_insights")
      .delete()
      .eq("id", insightId)
      .eq("workspace_id", workspaceId);
    if (error) {
      throw new Error("Unable to delete insight.");
    }
    return;
  }

  const token = await getAccessToken();
  const url = `${baseUrl}/api/ai/insights?id=${encodeURIComponent(
    insightId
  )}&workspaceId=${encodeURIComponent(workspaceId)}`;

  const response = await fetch(url, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const payload = (await response.json().catch(() => ({}))) as {
    success?: boolean;
    error?: string;
  };

  if (!response.ok || !payload.success) {
    throw new Error(payload.error ?? "Unable to delete insight.");
  }
}

async function generateCsvDirectlyFromSupabase(params: {
  workspaceId: string;
  from?: string | null;
  to?: string | null;
}): Promise<string> {
  const supabase = getSupabaseClient();
  let query = supabase
    .from("transactions")
    .select(
      "transaction_date, type, description, amount, currency, payment_method, notes, category:categories(name)"
    )
    .eq("workspace_id", params.workspaceId);

  if (params.from) query = query.gte("transaction_date", params.from);
  if (params.to) query = query.lte("transaction_date", params.to);

  const { data, error } = await query
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(5000);

  if (error) {
    throw new Error("Unable to export transactions right now.");
  }

  const csvRows = (data ?? []).map((row) => {
    const cat = Array.isArray(row.category)
      ? row.category[0] ?? null
      : row.category ?? null;
    return {
      date: row.transaction_date,
      type: row.type,
      title: row.description,
      category: cat?.name ?? "Uncategorized",
      amount: parseAmount(row.amount).toFixed(2),
      currency: resolveWorkspaceCurrency(row.currency),
      payment_method: row.payment_method ?? "",
      description: row.notes ?? "",
    };
  });

  return buildCsvDocument(csvRows, [
    { key: "date", header: "Date" },
    { key: "type", header: "Type" },
    { key: "title", header: "Title" },
    { key: "category", header: "Category" },
    { key: "amount", header: "Amount" },
    { key: "currency", header: "Currency" },
    { key: "payment_method", header: "Payment Method" },
    { key: "description", header: "Description" },
  ]);
}

export async function exportTransactionsCsv(params: {
  workspaceId: string;
  from?: string | null;
  to?: string | null;
}): Promise<string> {
  const baseUrl = getApiBaseUrl();
  let csvText: string;

  if (baseUrl) {
    const token = await getAccessToken();
    const query = new URLSearchParams({ workspaceId: params.workspaceId });
    if (params.from) query.set("from", params.from);
    if (params.to) query.set("to", params.to);

    const response = await fetch(
      `${baseUrl}/api/export/csv?${query.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      const errPayload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(errPayload.error ?? "Unable to export CSV right now.");
    }

    csvText = await response.text();
  } else {
    csvText = await generateCsvDirectlyFromSupabase(params);
  }

  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!baseDir) {
    throw new Error("Local file storage is unavailable on this device.");
  }

  await cleanupStaleCsvExports(baseDir, FileSystem);

  const fileUri = `${baseDir}${CSV_EXPORT_PREFIX}${Date.now()}.csv`;
  await FileSystem.writeAsStringAsync(fileUri, csvText, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(fileUri, {
      mimeType: "text/csv",
      dialogTitle: "Export SpendWise Transactions CSV",
      UTI: "public.comma-separated-values-text",
    });
    // Allow Android share intent receivers to read the file before removing from cache
    const timer = setTimeout(() => {
      void FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(
        () => undefined
      );
    }, 60_000);
    if (typeof (timer as { unref?: () => void }).unref === "function") {
      (timer as { unref: () => void }).unref();
    }
  }

  return fileUri;
}
