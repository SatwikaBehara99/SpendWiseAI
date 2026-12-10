import { z } from "zod";

export const PAYMENT_METHOD_OPTIONS = [
  { value: "card", label: "Card" },
  { value: "bank", label: "Bank Transfer" },
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI / Digital Wallet" },
  { value: "other", label: "Other" },
] as const;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function isValidIsoDate(value: string): boolean {
  if (!DATE_REGEX.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const uuidSchema = z
  .string()
  .trim()
  .regex(UUID_REGEX, "Invalid identifier.");

export const transactionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required.")
    .max(200, "Title must be 200 characters or fewer."),
  amount: z.preprocess(
    (val) => {
      if (typeof val === "number") return val;
      if (typeof val === "string") {
        const trimmed = val.trim();
        return trimmed === "" ? Number.NaN : Number(trimmed);
      }
      return Number.NaN;
    },
    z
      .number()
      .refine((n) => Number.isFinite(n), "Amount must be a valid number.")
      .refine((n) => n > 0, "Amount must be greater than 0.")
      .refine((n) => n <= 999999999.99, "Amount exceeds the maximum allowed limit.")
      .transform((n) => Math.round(n * 100) / 100)
  ),
  type: z.enum(["income", "expense"], {
    error: "Transaction type must be income or expense.",
  }),
  categoryId: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((val) => (!val || val === "uncategorized" ? null : val))
    .refine(
      (val) => val === null || UUID_REGEX.test(val),
      "Please select a valid category."
    ),
  transactionDate: z
    .string()
    .trim()
    .refine(isValidIsoDate, "Please enter a valid date (YYYY-MM-DD)."),
  paymentMethod: z
    .string()
    .trim()
    .max(50, "Payment method must be 50 characters or fewer.")
    .optional()
    .nullable()
    .transform((val) => (!val ? null : val)),
  description: z
    .string()
    .trim()
    .max(1000, "Description must be 1,000 characters or fewer.")
    .optional()
    .nullable()
    .transform((val) => (!val ? null : val)),
  receiptPath: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .transform((val) => (!val ? null : val)),
});

export const transactionFilterSchema = z.object({
  q: z
    .string()
    .trim()
    .max(120)
    .optional()
    .default("")
    .catch(""),
  type: z.enum(["all", "income", "expense"]).optional().default("all").catch("all"),
  categoryId: z
    .string()
    .trim()
    .optional()
    .default("all")
    .transform((val) =>
      val === "all" || UUID_REGEX.test(val) ? val : "all"
    )
    .catch("all"),
  from: z
    .string()
    .trim()
    .optional()
    .default("")
    .transform((val) => (isValidIsoDate(val) ? val : ""))
    .catch(""),
  to: z
    .string()
    .trim()
    .optional()
    .default("")
    .transform((val) => (isValidIsoDate(val) ? val : ""))
    .catch(""),
  page: z.coerce
    .number()
    .int()
    .min(1)
    .max(10000)
    .optional()
    .default(1)
    .catch(1),
});

export type TransactionFormValues = z.input<typeof transactionSchema>;
export type ParsedTransactionInput = z.output<typeof transactionSchema>;
export type TransactionFilters = z.output<typeof transactionFilterSchema>;

/**
 * Sanitizes free-text search input for PostgREST `.or(...ilike...)` filter syntax.
 */
export function sanitizePostgrestSearch(raw: string): string {
  return raw.replace(/[,%()*\\]/g, " ").trim().replace(/\s+/g, " ");
}
