import type {
  BillKind,
  BillStatus,
  RecurrenceFrequency,
} from "../../types/database";

export interface BillListItem {
  id: string;
  name: string;
  vendor: string | null;
  kind: BillKind;
  amount: number;
  currency: string;
  frequency: RecurrenceFrequency;
  next_due_date: string;
  autopay: boolean;
  status: BillStatus;
  reminder_days_before: number;
  notes: string | null;
  category: { id: string; name: string; color: string } | null;
}

export function estimateMonthlyEquivalent(
  amount: number,
  frequency: RecurrenceFrequency
): number {
  switch (frequency) {
    case "weekly":
      return (amount * 52) / 12;
    case "biweekly":
      return (amount * 26) / 12;
    case "monthly":
      return amount;
    case "quarterly":
      return amount / 3;
    case "yearly":
      return amount / 12;
    case "one_time":
      return 0;
  }
}

export function computeNextDueDate(
  currentIsoDate: string,
  frequency: RecurrenceFrequency
): string | null {
  if (frequency === "one_time") {
    return null;
  }

  const [yStr, mStr, dStr] = currentIsoDate.split("-");
  const year = Number(yStr);
  const month = Number(mStr) - 1;
  const day = Number(dStr);

  if (frequency === "weekly") {
    const d = new Date(Date.UTC(year, month, day + 7));
    return d.toISOString().slice(0, 10);
  }

  if (frequency === "biweekly") {
    const d = new Date(Date.UTC(year, month, day + 14));
    return d.toISOString().slice(0, 10);
  }

  const monthsToAdd =
    frequency === "monthly" ? 1 : frequency === "quarterly" ? 3 : 12;
  const targetMonthStart = new Date(Date.UTC(year, month + monthsToAdd, 1));
  const lastDayOfTargetMonth = new Date(
    Date.UTC(
      targetMonthStart.getUTCFullYear(),
      targetMonthStart.getUTCMonth() + 1,
      0
    )
  ).getUTCDate();

  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  const nextDate = new Date(
    Date.UTC(
      targetMonthStart.getUTCFullYear(),
      targetMonthStart.getUTCMonth(),
      clampedDay
    )
  );
  return nextDate.toISOString().slice(0, 10);
}
