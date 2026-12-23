"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { uuidSchema } from "@/lib/validations/transaction";
import {
  categorySchema,
  categoryUpdateSchema,
  type CategoryInput,
} from "@/lib/validations/category-budget";
import type { ActionResult } from "@/lib/finance/workspace-actions";

function revalidateCategoryDependents() {
  revalidatePath("/categories");
  revalidatePath("/transactions");
  revalidatePath("/budgets");
  revalidatePath("/analytics");
  revalidatePath("/dashboard");
}

async function hasDuplicateCategoryName(
  supabase: Awaited<ReturnType<typeof createClient>>,
  workspaceId: string,
  name: string,
  type: "income" | "expense",
  excludeId?: string
): Promise<string | null> {
  const { data } = await supabase
    .from("categories")
    .select("id, name, type")
    .or(`is_system.eq.true,workspace_id.eq.${workspaceId}`)
    .eq("type", type);

  const normalized = name.trim().toLowerCase();
  const match = (data ?? []).find(
    (c) => c.id !== excludeId && c.name.trim().toLowerCase() === normalized
  );
  return match ? match.name : null;
}

export async function createCategoryAction(
  input: CategoryInput
): Promise<ActionResult> {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication and workspace required." };
  }

  if (context.activeWorkspace.role === "viewer") {
    return {
      success: false,
      message: "Viewers do not have permission to create categories.",
    };
  }

  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid category data.",
    };
  }

  const supabase = await createClient();
  const dup = await hasDuplicateCategoryName(
    supabase,
    context.activeWorkspace.id,
    parsed.data.name,
    parsed.data.type
  );
  if (dup) {
    return {
      success: false,
      message: `A ${parsed.data.type} category named "${dup}" already exists.`,
    };
  }

  const { error } = await supabase.from("categories").insert({
    workspace_id: context.activeWorkspace.id,
    name: parsed.data.name,
    type: parsed.data.type,
    color: parsed.data.color,
    icon: parsed.data.icon,
    is_system: false,
    created_by: context.user.id,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        success: false,
        message: "A category with this name already exists for this type.",
      };
    }
    return { success: false, message: "Unable to create category." };
  }

  revalidateCategoryDependents();
  return { success: true, message: `Category "${parsed.data.name}" created.` };
}

export async function updateCategoryAction(
  categoryId: string,
  input: { name: string; color: string; icon: string }
): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(categoryId);
  if (!idParsed.success) {
    return { success: false, message: "Invalid category identifier." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication and workspace required." };
  }

  if (context.activeWorkspace.role === "viewer") {
    return {
      success: false,
      message: "Viewers do not have permission to edit categories.",
    };
  }

  const parsed = categoryUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid category data.",
    };
  }

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("categories")
    .select("id, type, workspace_id, is_system")
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id)
    .eq("is_system", false)
    .maybeSingle();

  if (!target) {
    return {
      success: false,
      message: "Custom category not found in this workspace.",
    };
  }

  const dup = await hasDuplicateCategoryName(
    supabase,
    context.activeWorkspace.id,
    parsed.data.name,
    target.type,
    target.id
  );
  if (dup) {
    return {
      success: false,
      message: `Another ${target.type} category named "${dup}" already exists.`,
    };
  }

  const { error } = await supabase
    .from("categories")
    .update({
      name: parsed.data.name,
      color: parsed.data.color,
      icon: parsed.data.icon,
    })
    .eq("id", target.id)
    .eq("workspace_id", context.activeWorkspace.id)
    .eq("is_system", false);

  if (error) {
    if (error.code === "23505") {
      return {
        success: false,
        message: "A category with this name already exists.",
      };
    }
    return { success: false, message: "Unable to update category." };
  }

  revalidateCategoryDependents();
  return { success: true, message: `Category "${parsed.data.name}" updated.` };
}

export async function archiveCategoryAction(
  categoryId: string,
  isArchived: boolean
): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(categoryId);
  if (!idParsed.success) {
    return { success: false, message: "Invalid category identifier." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication and workspace required." };
  }

  if (context.activeWorkspace.role === "viewer") {
    return {
      success: false,
      message: "Viewers do not have permission to archive categories.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("categories")
    .update({ is_archived: isArchived })
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id)
    .eq("is_system", false);

  if (error) {
    if (
      error.code === "42703" ||
      error.message.toLowerCase().includes("is_archived")
    ) {
      return {
        success: false,
        message:
          "Archiving requires database migration 0005_categories_archive.sql to be applied.",
      };
    }
    return { success: false, message: "Unable to update archive status." };
  }

  revalidateCategoryDependents();
  return {
    success: true,
    message: isArchived ? "Category archived." : "Category restored.",
  };
}

export async function deleteCategoryAction(
  categoryId: string
): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(categoryId);
  if (!idParsed.success) {
    return { success: false, message: "Invalid category identifier." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication and workspace required." };
  }

  if (!["owner", "admin"].includes(context.activeWorkspace.role)) {
    return {
      success: false,
      message: "Only owners and admins can delete custom categories.",
    };
  }

  const supabase = await createClient();
  const workspaceId = context.activeWorkspace.id;

  const [txRes, budgetRes, billRes] = await Promise.all([
    supabase
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("category_id", idParsed.data),
    supabase
      .from("budgets")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("category_id", idParsed.data),
    supabase
      .from("bills_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("category_id", idParsed.data),
  ]);

  if (txRes.error || budgetRes.error || billRes.error) {
    return {
      success: false,
      message: "Unable to verify category usage before deletion.",
    };
  }

  const txCount = txRes.count ?? 0;
  const budgetCount = budgetRes.count ?? 0;
  const billCount = billRes.count ?? 0;
  if (txCount + budgetCount + billCount > 0) {
    return {
      success: false,
      message: `Category is in use (${txCount} transactions, ${budgetCount} budgets, ${billCount} bills). Archive it instead to preserve historical references.`,
    };
  }

  const { data, error } = await supabase
    .from("categories")
    .delete()
    .eq("id", idParsed.data)
    .eq("workspace_id", workspaceId)
    .eq("is_system", false)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      success: false,
      message: "Category not found or cannot be deleted.",
    };
  }

  revalidateCategoryDependents();
  return { success: true, message: "Custom category deleted." };
}
