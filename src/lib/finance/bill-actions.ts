"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { uuidSchema } from "@/lib/validations/transaction";
import { billSchema, type BillInput } from "@/lib/validations/bill";
import { computeNextDueDate } from "@/lib/finance/bills";
import { parseAmount } from "@/lib/finance/summary";
import { resolveWorkspaceCurrency } from "@/lib/utils";
import type { ActionResult } from "@/lib/finance/workspace-actions";
import type { BillStatus } from "@/types/database";

export async function createBillAction(
  input: BillInput
): Promise<ActionResult> {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication and workspace required." };
  }

  if (context.activeWorkspace.role === "viewer") {
    return { success: false, message: "Viewers cannot create bills." };
  }

  const parsed = billSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid bill details.",
    };
  }

  const supabase = await createClient();
  if (parsed.data.categoryId) {
    const { data: cat } = await supabase
      .from("categories")
      .select("id, type, is_system, workspace_id")
      .eq("id", parsed.data.categoryId)
      .maybeSingle();

    if (
      !cat ||
      (!cat.is_system && cat.workspace_id !== context.activeWorkspace.id) ||
      cat.type !== "expense"
    ) {
      return {
        success: false,
        message: "Select a valid expense category.",
      };
    }
  }

  const { error } = await supabase.from("bills_subscriptions").insert({
    workspace_id: context.activeWorkspace.id,
    category_id: parsed.data.categoryId,
    name: parsed.data.name,
    vendor: parsed.data.vendor,
    kind: parsed.data.kind,
    amount: parsed.data.amount,
    currency: resolveWorkspaceCurrency(context.activeWorkspace.currency),
    frequency: parsed.data.frequency,
    next_due_date: parsed.data.nextDueDate,
    autopay: parsed.data.autopay,
    status: "active",
    reminder_days_before: parsed.data.reminderDaysBefore,
    notes: parsed.data.notes,
    created_by: context.user.id,
  });

  if (error) {
    return { success: false, message: "Unable to save bill or subscription." };
  }

  revalidatePath("/bills");
  return { success: true, message: `"${parsed.data.name}" added.` };
}

export async function markBillPaidAction(
  billId: string
): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(billId);
  if (!idParsed.success) {
    return { success: false, message: "Invalid bill identifier." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication and workspace required." };
  }

  if (context.activeWorkspace.role === "viewer") {
    return { success: false, message: "Viewers cannot record bill payments." };
  }

  const supabase = await createClient();
  const { data: bill, error: fetchError } = await supabase
    .from("bills_subscriptions")
    .select("*")
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id)
    .maybeSingle();

  if (fetchError || !bill) {
    return { success: false, message: "Bill not found in this workspace." };
  }

  const today = new Date().toISOString().slice(0, 10);
  const { error: txError } = await supabase.from("transactions").insert({
    workspace_id: context.activeWorkspace.id,
    user_id: context.user.id,
    category_id: bill.category_id,
    bill_id: bill.id,
    type: "expense",
    amount: parseAmount(bill.amount),
    currency: resolveWorkspaceCurrency(
      bill.currency,
      context.activeWorkspace.currency
    ),
    description: bill.name,
    merchant: bill.vendor,
    transaction_date: today,
    payment_method: bill.autopay ? "bank" : null,
    is_recurring: bill.frequency !== "one_time",
    notes: `Recorded from ${bill.kind}: ${bill.name}`,
  });

  if (txError) {
    return { success: false, message: "Unable to record payment transaction." };
  }

  const nextDue = computeNextDueDate(bill.next_due_date, bill.frequency);
  const { error: updateError } = await supabase
    .from("bills_subscriptions")
    .update(
      nextDue
        ? { next_due_date: nextDue, status: "active" }
        : { status: "paid" }
    )
    .eq("id", bill.id)
    .eq("workspace_id", context.activeWorkspace.id);

  if (updateError) {
    return {
      success: false,
      message: "Payment recorded, but next due date could not be updated.",
    };
  }

  revalidatePath("/bills");
  revalidatePath("/transactions");
  revalidatePath("/budgets");
  revalidatePath("/dashboard");
  return {
    success: true,
    message: nextDue
      ? `Recorded "${bill.name}" payment and advanced due date to ${nextDue}.`
      : `Recorded "${bill.name}" payment and marked as paid.`,
  };
}

export async function updateBillStatusAction(
  billId: string,
  status: BillStatus
): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(billId);
  if (!idParsed.success) {
    return { success: false, message: "Invalid bill identifier." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication and workspace required." };
  }

  if (context.activeWorkspace.role === "viewer") {
    return { success: false, message: "Viewers cannot modify bills." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("bills_subscriptions")
    .update({ status })
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id);

  if (error) {
    return { success: false, message: "Unable to update bill status." };
  }

  revalidatePath("/bills");
  return { success: true, message: "Status updated." };
}

export async function deleteBillAction(billId: string): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(billId);
  if (!idParsed.success) {
    return { success: false, message: "Invalid bill identifier." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication and workspace required." };
  }

  if (!["owner", "admin"].includes(context.activeWorkspace.role)) {
    return {
      success: false,
      message: "Only owners and admins can delete bills.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("bills_subscriptions")
    .delete()
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id);

  if (error) {
    return { success: false, message: "Unable to delete bill." };
  }

  revalidatePath("/bills");
  return { success: true, message: "Bill deleted." };
}
