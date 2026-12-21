import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/finance/summary";
import {
  estimateMonthlyEquivalent,
  type BillListItem,
} from "./bills-math";

export * from "./bills-math";

export async function getWorkspaceBills(workspaceId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("bills_subscriptions")
    .select(
      "id, name, vendor, kind, amount, currency, frequency, next_due_date, autopay, status, reminder_days_before, notes, category:categories(id, name, color)"
    )
    .eq("workspace_id", workspaceId)
    .order("next_due_date", { ascending: true });

  if (error) {
    return {
      items: [] as BillListItem[],
      monthlyRecurringEstimate: 0,
      dueSoonCount: 0,
      error: "Unable to load bills and subscriptions right now.",
    };
  }

  const today = new Date();
  const in7Days = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  let monthlyEstimate = 0;
  let dueSoonCount = 0;

  const items: BillListItem[] = (data ?? []).map((row) => {
    const amount = parseAmount(row.amount);
    const rawCat = Array.isArray(row.category)
      ? row.category[0] ?? null
      : row.category ?? null;

    if (row.status === "active") {
      monthlyEstimate += estimateMonthlyEquivalent(amount, row.frequency);
      if (row.next_due_date <= in7Days) {
        dueSoonCount += 1;
      }
    }

    return {
      id: row.id,
      name: row.name,
      vendor: row.vendor,
      kind: row.kind,
      amount,
      currency: row.currency,
      frequency: row.frequency,
      next_due_date: row.next_due_date,
      autopay: row.autopay,
      status: row.status,
      reminder_days_before: row.reminder_days_before,
      notes: row.notes,
      category: rawCat,
    };
  });

  return {
    items,
    monthlyRecurringEstimate: Math.round(monthlyEstimate * 100) / 100,
    dueSoonCount,
    error: null,
  };
}
