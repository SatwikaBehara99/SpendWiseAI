import { z } from "zod";
import { uuidSchema } from "@/lib/validations/transaction";

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const MONTH_REGEX = /^\d{4}-\d{2}$/;

export const CATEGORY_COLOR_PRESETS = [
  "#10b981",
  "#059669",
  "#3b82f6",
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#f43f5e",
  "#f97316",
  "#f59e0b",
  "#14b8a6",
  "#06b6d4",
  "#64748b",
] as const;

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(50, "Category name must be 50 characters or fewer."),
  type: z.enum(["income", "expense"]),
  color: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, "Select a valid hex color.")
    .default("#10b981"),
  icon: z.string().trim().min(1).max(32).default("tag"),
});

export const monthParamSchema = z
  .string()
  .trim()
  .regex(MONTH_REGEX, "Invalid month format (YYYY-MM).")
  .catch(new Date().toISOString().slice(0, 7));

export const budgetSchema = z.object({
  month: z.string().trim().regex(MONTH_REGEX, "Select a valid month."),
  categoryId: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (!v || v === "overall" ? null : v))
    .refine(
      (v) => v === null || uuidSchema.safeParse(v).success,
      "Select a valid category."
    ),
  limitAmount: z.preprocess(
    (v) => (typeof v === "number" ? v : Number(String(v ?? "").trim())),
    z
      .number()
      .refine((n) => Number.isFinite(n) && n > 0, "Limit must be greater than 0.")
      .refine((n) => n <= 999999999.99, "Limit exceeds maximum allowed value.")
      .transform((n) => Math.round(n * 100) / 100)
  ),
  alertThresholdPct: z.coerce
    .number()
    .int()
    .min(1, "Threshold must be between 1 and 100.")
    .max(100, "Threshold must be between 1 and 100.")
    .default(80),
});

export type CategoryInput = z.input<typeof categorySchema>;
export type BudgetInput = z.input<typeof budgetSchema>;
