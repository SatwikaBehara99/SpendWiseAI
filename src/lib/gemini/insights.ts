import { z } from "zod";
import { DEFAULT_GEMINI_MODEL, getGeminiClient } from "@/lib/gemini/client";
import {
  buildSpendingInsightsPrompt,
  sanitizePromptLabel,
  type SpendingSnapshotForAI,
} from "@/lib/gemini/prompt";
import type { AiInsightRecommendation } from "@/types/database";

export { buildSpendingInsightsPrompt, sanitizePromptLabel };
export type { SpendingSnapshotForAI };

const insightOutputSchema = z.object({
  summary: z.string().min(10).max(1200),
  recommendations: z
    .array(
      z.object({
        title: z.string().min(3).max(120),
        detail: z.string().min(10).max(500),
        potential_monthly_savings: z.number().nonnegative().optional(),
        priority: z.enum(["high", "medium", "low"]),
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

  const response = await ai.models.generateContent({
    model: DEFAULT_GEMINI_MODEL,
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

  const json = JSON.parse(cleaned);
  const parsed = insightOutputSchema.parse(json);

  return {
    summary: parsed.summary,
    recommendations: parsed.recommendations,
    model: DEFAULT_GEMINI_MODEL,
  };
}
