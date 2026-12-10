export { cn } from "cn";

export const DEFAULT_CURRENCY = "INR";
export const DEFAULT_CURRENCY_LOCALE = "en-IN";

/**
 * Resolves the workspace currency, normalizing legacy Postgres `'USD'` defaults
 * to Indian Rupees (`INR`) so all financial displays use `₹` consistently.
 */
export function resolveWorkspaceCurrency(
  workspaceCurrency?: string | null,
  profileCurrency?: string | null
): string {
  const candidate = workspaceCurrency ?? profileCurrency;
  if (!candidate || candidate === "USD") {
    return DEFAULT_CURRENCY;
  }
  return candidate;
}

export function formatCurrency(
  amount: number,
  currency = DEFAULT_CURRENCY,
  locale?: string
): string {
  const normalizedCurrency =
    !currency || currency === "USD" ? DEFAULT_CURRENCY : currency;
  const effectiveLocale =
    locale ?? (normalizedCurrency === "INR" ? DEFAULT_CURRENCY_LOCALE : "en-US");

  return new Intl.NumberFormat(effectiveLocale, {
    style: "currency",
    currency: normalizedCurrency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatShortDate(dateInput: string | Date): string {
  const isDateOnly =
    typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput);
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(isDateOnly ? { timeZone: "UTC" } : {}),
  }).format(date);
}
