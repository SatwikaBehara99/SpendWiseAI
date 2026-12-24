"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { uuidSchema } from "@/lib/validations/transaction";
import {
  budgetSchema,
  type BudgetInput,
} from "@/lib/validations/category-budget";
import { getMonthDateBounds } from "@/lib/finance/budgets";
import type { ActionResult } from "@/lib/finance/workspace-actions";

export async function upsertBudgetAction(
  input: BudgetInput
): Promise<ActionResult> {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication and workspace required." };
  }

  if (context.activeWorkspace.role === "viewer") {
    return {
      success: false,
      message: "Viewers cannot modify budgets.",
    };
  }

  const parsed = budgetSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid budget details.",
    };
  }

  const supabase = await createClient();
  const workspaceId = context.activeWorkspace.id;

  if (parsed.data.categoryId) {
    const { data: cat } = await supabase
      .from("categories")
      .select("id, type, is_system, workspace_id")
      .eq("id", parsed.data.categoryId)
      .maybeSingle();

    if (
      !cat ||
      (!cat.is_system && cat.workspace_id !== workspaceId) ||
      cat.type !== "expense"
    ) {
      return {
        success: false,
        message: "Budgets can only be set for valid expense categories.",
      };
    }
  }

  const { monthDate } = getMonthDateBounds(parsed.data.month);

  let existingQuery = supabase
    .from("budgets")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("month", monthDate);

  existingQuery =
    parsed.data.categoryId === null
      ? existingQuery.is("category_id", null)
      : existingQuery.eq("category_id", parsed.data.categoryId);

  const { data: existing } = await existingQuery.maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("budgets")
      .update({
        limit_amount: parsed.data.limitAmount,
        alert_threshold_pct: parsed.data.alertThresholdPct,
      })
      .eq("id", existing.id)
      .eq("workspace_id", workspaceId);

    if (error) {
      return { success: false, message: "Unable to update budget." };
    }
  } else {
    const { error } = await supabase.from("budgets").insert({
      workspace_id: workspaceId,
      category_id: parsed.data.categoryId,
      month: monthDate,
      limit_amount: parsed.data.limitAmount,
      alert_threshold_pct: parsed.data.alertThresholdPct,
      created_by: context.user.id,
    });

    if (error) {
      if (error.code === "23505") {
        return {
          success: false,
          message:
            "A budget for this target and month already exists. Edit the existing budget instead.",
        };
      }
      return { success: false, message: "Unable to create budget." };
    }
  }

  revalidatePath("/budgets");
  revalidatePath("/dashboard");
  revalidatePath("/analytics");
  return {
    success: true,
    message: existing ? "Monthly budget updated." : "Monthly budget saved.",
  };
}

export async function deleteBudgetAction(
  budgetId: string
): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(budgetId);
  if (!idParsed.success) {
    return { success: false, message: "Invalid budget identifier." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication and workspace required." };
  }

  if (!["owner", "admin"].includes(context.activeWorkspace.role)) {
    return {
      success: false,
      message: "Only owners and admins can delete budgets.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("budgets")
    .delete()
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id);

  if (error) {
    return { success: false, message: "Unable to delete budget." };
  }

  revalidatePath("/budgets");
  revalidatePath("/dashboard");
  revalidatePath("/analytics");
  return { success: true, message: "Budget removed." };
}
