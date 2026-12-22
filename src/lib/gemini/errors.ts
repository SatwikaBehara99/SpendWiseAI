import { z } from "zod";

export type GeminiErrorCategory =
  | "auth"
  | "model"
  | "quota"
  | "invalid_response"
  | "upstream";

export class GeminiGenerationError extends Error {
  readonly statusCode: number;
  readonly category: GeminiErrorCategory;
  readonly upstreamStatus?: number;

  constructor(params: {
    category: GeminiErrorCategory;
    statusCode: number;
    message: string;
    upstreamStatus?: number;
  }) {
    super(params.message);
    this.name = "GeminiGenerationError";
    this.category = params.category;
    this.statusCode = params.statusCode;
    this.upstreamStatus = params.upstreamStatus;
  }
}

export function classifyGeminiError(err: unknown): GeminiGenerationError {
  if (err instanceof GeminiGenerationError) {
    return err;
  }

  if (err instanceof SyntaxError || err instanceof z.ZodError) {
    return new GeminiGenerationError({
      category: "invalid_response",
      statusCode: 502,
      message: "Gemini returned an unexpected response format. Please try again.",
    });
  }

  const record =
    typeof err === "object" && err !== null
      ? (err as { status?: unknown; statusCode?: unknown; message?: unknown })
      : null;

  const rawStatus =
    typeof record?.status === "number"
      ? record.status
      : typeof record?.statusCode === "number"
        ? record.statusCode
        : undefined;
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof record?.message === "string"
        ? record.message
        : String(err ?? "");
  const lower = rawMessage.toLowerCase();

  if (
    rawStatus === 401 ||
    rawStatus === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied") ||
    lower.includes("permission denied")
  ) {
    return new GeminiGenerationError({
      category: "auth",
      statusCode: 502,
      upstreamStatus: rawStatus,
      message:
        "AI service authentication failed on the server. Please verify the server GEMINI_API_KEY configuration.",
    });
  }

  if (
    rawStatus === 404 ||
    lower.includes("not_found") ||
    lower.includes("no longer available") ||
    lower.includes("is not found for api version")
  ) {
    return new GeminiGenerationError({
      category: "model",
      statusCode: 502,
      upstreamStatus: rawStatus,
      message:
        "Configured Gemini AI model is currently unavailable on the server.",
    });
  }

  if (
    rawStatus === 429 ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit")
  ) {
    return new GeminiGenerationError({
      category: "quota",
      statusCode: 503,
      upstreamStatus: rawStatus,
      message:
        "Google Gemini API quota is temporarily busy. Please try again in a moment.",
    });
  }

  return new GeminiGenerationError({
    category: "upstream",
    statusCode: 502,
    upstreamStatus: rawStatus,
    message:
      "Unable to reach the Gemini AI service right now. Please try again shortly.",
  });
}
