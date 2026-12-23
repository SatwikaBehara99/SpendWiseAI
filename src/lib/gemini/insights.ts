import { z } from "zod";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_CANDIDATES,
  getGeminiClient,
} from "@/lib/gemini/client";
import {
  classifyGeminiError,
  GeminiGenerationError,
  type GeminiErrorCategory,
} from "@/lib/gemini/errors";
import {
  buildSpendingInsightsPrompt,
  sanitizePromptLabel,
  type SpendingSnapshotForAI,
} from "@/lib/gemini/prompt";
import type { AiInsightRecommendation } from "@/types/database";

export {
  buildSpendingInsightsPrompt,
  classifyGeminiError,
  GeminiGenerationError,
  sanitizePromptLabel,
};
export type { GeminiErrorCategory, SpendingSnapshotForAI };

const insightOutputSchema = z.object({
  summary: z
    .string()
    .trim()
    .min(10)
    .transform((s) => s.slice(0, 1200)),
  recommendations: z
    .array(
      z.object({
        title: z
          .string()
          .trim()
          .min(3)
          .transform((s) => s.slice(0, 120)),
        detail: z
          .string()
          .trim()
          .min(10)
          .transform((s) => s.slice(0, 650)),
        potential_monthly_savings: z
          .number()
          .nonnegative()
          .nullable()
          .optional()
          .transform((v) =>
            typeof v === "number" && Number.isFinite(v)
              ? Math.round(v * 100) / 100
              : undefined
          ),
        priority: z.preprocess(
          (val) =>
            typeof val === "string" ? val.trim().toLowerCase() : val,
          z.enum(["high", "medium", "low"])
        ),
      })
    )
    .min(1)
    .max(5),
});

export function isGeminiApiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim() ?? "";
  return Boolean(key && !key.startsWith("your-") && key.length >= 20);
}

export async function generateSpendingInsights(
  snapshot: SpendingSnapshotForAI
): Promise<{
  summary: string;
  recommendations: AiInsightRecommendation[];
  model: string;
}> {
  const ai = getGeminiClient();
  const prompt = buildSpendingInsightsPrompt(snapshot);

  let lastError: GeminiGenerationError | null = null;

  for (const modelName of GEMINI_MODEL_CANDIDATES) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const rawText = response.text?.trim() ?? "";
      const cleaned = rawText
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();

      if (!cleaned) {
        throw new GeminiGenerationError({
          category: "invalid_response",
          statusCode: 502,
          message:
            "Gemini returned an empty response. Please try again shortly.",
        });
      }

      const json = JSON.parse(cleaned);
      const parsed = insightOutputSchema.parse(json);

      return {
        summary: parsed.summary,
        recommendations: parsed.recommendations,
        model: modelName || DEFAULT_GEMINI_MODEL,
      };
    } catch (err) {
      const classified = classifyGeminiError(err);
      lastError = classified;
      if (classified.category !== "model") {
        throw classified;
      }
    }
  }

  throw (
    lastError ??
    new GeminiGenerationError({
      category: "upstream",
      statusCode: 502,
      message: "Unable to generate AI spending insights right now.",
    })
  );
}
