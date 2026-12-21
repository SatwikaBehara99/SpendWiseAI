"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { uuidSchema } from "@/lib/validations/transaction";
import {
  categorySchema,
  type CategoryInput,
} from "@/lib/validations/category-budget";
import type { ActionResult } from "@/lib/finance/workspace-actions";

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

  revalidatePath("/categories");
  revalidatePath("/transactions");
  revalidatePath("/budgets");
  return { success: true, message: `Category "${parsed.data.name}" created.` };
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
  const { data, error } = await supabase
    .from("categories")
    .delete()
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id)
    .eq("is_system", false)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      success: false,
      message: "Category not found or cannot be deleted.",
    };
  }

  revalidatePath("/categories");
  revalidatePath("/transactions");
  revalidatePath("/budgets");
  revalidatePath("/dashboard");
  return { success: true, message: "Custom category deleted." };
}
