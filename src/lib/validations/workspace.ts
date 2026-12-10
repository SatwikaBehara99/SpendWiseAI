import { z } from "zod";

export const CURRENCY_OPTIONS = [
  { value: "INR", label: "INR (₹)" },
  { value: "USD", label: "USD ($)" },
  { value: "EUR", label: "EUR (€)" },
  { value: "GBP", label: "GBP (£)" },
  { value: "CAD", label: "CAD ($)" },
  { value: "AUD", label: "AUD ($)" },
] as const;

export const currencySchema = z.enum([
  "INR",
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
]);

export const profileUpdateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(80, "Full name must be 80 characters or fewer."),
  defaultCurrency: currencySchema,
});

export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Workspace name must be at least 2 characters.")
    .max(80, "Workspace name must be 80 characters or fewer."),
  currency: currencySchema,
});

export const inviteMemberSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email is required.")
    .email("Please enter a valid email address.")
    .transform((v) => v.toLowerCase()),
  role: z.enum(["admin", "member", "viewer"]),
});

export const memberRoleUpdateSchema = z.object({
  role: z.enum(["owner", "admin", "member", "viewer"]),
});
