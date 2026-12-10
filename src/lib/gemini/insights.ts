import { z } from "zod";
import { DEFAULT_GEMINI_MODEL, getGeminiClient } from "@/lib/gemini/client";
import type { AiInsightRecommendation } from "@/types/database";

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

export interface SpendingSnapshotForAI {
  workspaceName: string;
  workspaceType: "personal" | "family";
  currency: string;
  periodStart: string;
  periodEnd: string;
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  transactionCount: number;
  topCategories: Array<{
    name: string;
    amount: number;
    sharePct: number;
    count: number;
  }>;
  monthlyRecurringBillsEstimate: number;
}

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

  const prompt = [
    "You are a concise, practical personal & family finance analyst for SpendWise AI.",
    "Analyze the workspace cashflow snapshot below and return strictly valid JSON matching:",
    `{"summary":"2-3 sentence executive overview referencing real numbers and currency","recommendations":[{"title":"Short action title","detail":"Specific actionable recommendation grounded in the numbers","potential_monthly_savings":0,"priority":"high|medium|low"}]}`,
    "Rules:",
    "- Base every insight strictly on the provided numbers; never invent transactions.",
    "- Keep 3 to 4 high-signal recommendations.",
    `- Use currency ${snapshot.currency}.`,
    "",
    "Workspace Snapshot JSON:",
    JSON.stringify(snapshot),
  ].join("\n");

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
