import { z } from "zod";
import { isValidIsoDate, uuidSchema } from "@/lib/validations/transaction";

export const BILL_FREQUENCY_OPTIONS = [
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Biweekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
  { value: "one_time", label: "One-time" },
] as const;

export const billSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(100, "Name must be 100 characters or fewer."),
  vendor: z
    .string()
    .trim()
    .max(100, "Vendor must be 100 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (!v ? null : v)),
  kind: z.enum(["bill", "subscription"]),
  amount: z.preprocess(
    (v) => (typeof v === "number" ? v : Number(String(v ?? "").trim())),
    z
      .number()
      .refine((n) => Number.isFinite(n) && n > 0, "Amount must be greater than 0.")
      .refine((n) => n <= 999999999.99, "Amount exceeds maximum limit.")
      .transform((n) => Math.round(n * 100) / 100)
  ),
  frequency: z.enum([
    "weekly",
    "biweekly",
    "monthly",
    "quarterly",
    "yearly",
    "one_time",
  ]),
  nextDueDate: z
    .string()
    .trim()
    .refine(isValidIsoDate, "Please select a valid due date."),
  categoryId: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (!v || v === "uncategorized" ? null : v))
    .refine(
      (v) => v === null || uuidSchema.safeParse(v).success,
      "Select a valid category."
    ),
  autopay: z.boolean().default(false),
  reminderDaysBefore: z.coerce.number().int().min(0).max(60).default(3),
  notes: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => (!v ? null : v)),
});

export type BillInput = z.input<typeof billSchema>;
