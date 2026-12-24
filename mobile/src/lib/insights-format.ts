import type {
  AiInsightRecommendation,
  AiInsightRow,
} from "@shared/types/database";

export function normalizeInsightRecommendations(
  raw: unknown
): AiInsightRecommendation[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object"
    )
    .map((item) => {
      const rawPriority =
        typeof item.priority === "string"
          ? item.priority.trim().toLowerCase()
          : "medium";
      const priority: "high" | "medium" | "low" =
        rawPriority === "high" || rawPriority === "low"
          ? rawPriority
          : "medium";
      const savings =
        typeof item.potential_monthly_savings === "number" &&
        Number.isFinite(item.potential_monthly_savings)
          ? item.potential_monthly_savings
          : undefined;
      return {
        title: String(item.title ?? "Recommendation"),
        detail: String(item.detail ?? ""),
        priority,
        ...(savings !== undefined ? { potential_monthly_savings: savings } : {}),
      };
    });
}

export function normalizeAiInsightRow(row: AiInsightRow): AiInsightRow {
  return {
    ...row,
    recommendations: normalizeInsightRecommendations(row.recommendations),
  };
}
