"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { isReceiptPathValidForWorkspace } from "@/lib/finance/receipts";
import { resolveWorkspaceCurrency } from "@/lib/utils";
import {
  transactionSchema,
  uuidSchema,
  type TransactionFormValues,
} from "@/lib/validations/transaction";

export interface TransactionActionResult {
  success: boolean;
  message?: string;
  fieldErrors?: Record<string, string | undefined>;
}

async function validateCategoryForWorkspace(
  categoryId: string | null,
  expectedType: "income" | "expense",
  workspaceId: string
): Promise<string | null> {
  if (!categoryId) {
    return null;
  }

  const supabase = await createClient();
  const { data: category, error } = await supabase
    .from("categories")
    .select("id, type, is_system, workspace_id")
    .eq("id", categoryId)
    .maybeSingle();

  if (error || !category) {
    return "Selected category could not be found in this workspace.";
  }

  if (!category.is_system && category.workspace_id !== workspaceId) {
    return "Selected category does not belong to this workspace.";
  }

  if (category.type !== expectedType) {
    return `Selected category is for ${category.type}, not ${expectedType}.`;
  }

  return null;
}

export async function createTransactionAction(
  input: TransactionFormValues
): Promise<TransactionActionResult> {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context || !context.activeWorkspace) {
    return {
      success: false,
      message: "You must be signed in with an active workspace.",
    };
  }

  if (context.activeWorkspace.role === "viewer") {
    return {
      success: false,
      message: "Viewers do not have permission to add transactions.",
    };
  }

  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    return {
      success: false,
      message: "Please review the highlighted transaction fields.",
      fieldErrors: {
        title: flattened.title?.[0],
        amount: flattened.amount?.[0],
        type: flattened.type?.[0],
        categoryId: flattened.categoryId?.[0],
        transactionDate: flattened.transactionDate?.[0],
        paymentMethod: flattened.paymentMethod?.[0],
        description: flattened.description?.[0],
      },
    };
  }

  const categoryError = await validateCategoryForWorkspace(
    parsed.data.categoryId,
    parsed.data.type,
    context.activeWorkspace.id
  );
  if (categoryError) {
    return {
      success: false,
      message: categoryError,
      fieldErrors: { categoryId: categoryError },
    };
  }

  if (
    parsed.data.receiptPath &&
    !isReceiptPathValidForWorkspace(
      parsed.data.receiptPath,
      context.activeWorkspace.id
    )
  ) {
    return {
      success: false,
      message: "Invalid receipt file reference for this workspace.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("transactions").insert({
    workspace_id: context.activeWorkspace.id,
    user_id: context.user.id,
    category_id: parsed.data.categoryId,
    type: parsed.data.type,
    amount: parsed.data.amount,
    currency: resolveWorkspaceCurrency(context.activeWorkspace.currency),
    description: parsed.data.title,
    notes: parsed.data.description,
    transaction_date: parsed.data.transactionDate,
    payment_method: parsed.data.paymentMethod,
    receipt_path: parsed.data.receiptPath,
  });

  if (error) {
    return {
      success: false,
      message: "Unable to save transaction right now. Please try again.",
    };
  }

  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/analytics");
  revalidatePath("/budgets");

  return {
    success: true,
    message: "Transaction added successfully.",
  };
}

export async function updateTransactionAction(
  transactionId: string,
  input: TransactionFormValues
): Promise<TransactionActionResult> {
  const idParsed = uuidSchema.safeParse(transactionId);
  if (!idParsed.success) {
    return {
      success: false,
      message: "Invalid transaction identifier.",
    };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context || !context.activeWorkspace) {
    return {
      success: false,
      message: "You must be signed in with an active workspace.",
    };
  }

  if (context.activeWorkspace.role === "viewer") {
    return {
      success: false,
      message: "Viewers do not have permission to edit transactions.",
    };
  }

  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    return {
      success: false,
      message: "Please review the highlighted transaction fields.",
      fieldErrors: {
        title: flattened.title?.[0],
        amount: flattened.amount?.[0],
        type: flattened.type?.[0],
        categoryId: flattened.categoryId?.[0],
        transactionDate: flattened.transactionDate?.[0],
        paymentMethod: flattened.paymentMethod?.[0],
        description: flattened.description?.[0],
      },
    };
  }

  const categoryError = await validateCategoryForWorkspace(
    parsed.data.categoryId,
    parsed.data.type,
    context.activeWorkspace.id
  );
  if (categoryError) {
    return {
      success: false,
      message: categoryError,
      fieldErrors: { categoryId: categoryError },
    };
  }

  if (
    parsed.data.receiptPath &&
    !isReceiptPathValidForWorkspace(
      parsed.data.receiptPath,
      context.activeWorkspace.id
    )
  ) {
    return {
      success: false,
      message: "Invalid receipt file reference for this workspace.",
    };
  }

  const supabase = await createClient();
  const { data: existingTx } = await supabase
    .from("transactions")
    .select("receipt_path")
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id)
    .maybeSingle();

  const { data, error } = await supabase
    .from("transactions")
    .update({
      category_id: parsed.data.categoryId,
      type: parsed.data.type,
      amount: parsed.data.amount,
      description: parsed.data.title,
      notes: parsed.data.description,
      transaction_date: parsed.data.transactionDate,
      payment_method: parsed.data.paymentMethod,
      receipt_path: parsed.data.receiptPath,
    })
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id)
    .select("id")
    .maybeSingle();

  if (
    !error &&
    data &&
    existingTx?.receipt_path &&
    existingTx.receipt_path !== parsed.data.receiptPath
  ) {
    await supabase.storage.from("receipts").remove([existingTx.receipt_path]);
  }

  if (error) {
    return {
      success: false,
      message: "Unable to update transaction right now. Please try again.",
    };
  }

  if (!data) {
    return {
      success: false,
      message:
        "Transaction was not found or you do not have permission to edit it.",
    };
  }

  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/analytics");
  revalidatePath("/budgets");

  return {
    success: true,
    message: "Transaction updated successfully.",
  };
}

export async function deleteTransactionAction(
  transactionId: string
): Promise<TransactionActionResult> {
  const idParsed = uuidSchema.safeParse(transactionId);
  if (!idParsed.success) {
    return {
      success: false,
      message: "Invalid transaction identifier.",
    };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context || !context.activeWorkspace) {
    return {
      success: false,
      message: "You must be signed in with an active workspace.",
    };
  }

  if (context.activeWorkspace.role === "viewer") {
    return {
      success: false,
      message: "Viewers do not have permission to delete transactions.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id)
    .select("id, receipt_path")
    .maybeSingle();

  if (error) {
    return {
      success: false,
      message: "Unable to delete transaction right now. Please try again.",
    };
  }

  if (!data) {
    return {
      success: false,
      message:
        "Transaction was not found or you do not have permission to delete it.",
    };
  }

  if (data.receipt_path) {
    await supabase.storage.from("receipts").remove([data.receipt_path]);
  }

  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/analytics");
  revalidatePath("/budgets");

  return {
    success: true,
    message: "Transaction deleted.",
  };
}

export async function getReceiptSignedUrlAction(receiptPath: string): Promise<{
  success: boolean;
  url?: string;
  message?: string;
}> {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "Authentication required." };
  }

  if (!isReceiptPathValidForWorkspace(receiptPath, context.activeWorkspace.id)) {
    return {
      success: false,
      message: "You do not have permission to view this receipt.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from("receipts")
    .createSignedUrl(receiptPath, 120);

  if (error || !data?.signedUrl) {
    return { success: false, message: "Unable to generate receipt preview link." };
  }

  return { success: true, url: data.signedUrl };
}
