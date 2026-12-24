import {
  buildFinancialDashboardSummary,
  computeMonthlyBudgetPlan,
  getLocalIsoDate,
  getLocalMonthKey,
  localCalendarAsUtcDate,
  parseAmount,
  type FinancialDashboardSummary,
  type MonthlyBudgetPlanSummary,
  type RawDashboardTransactionRow,
} from "@shared/lib/finance/summary";
import {
  computeBudgetProgressList,
  getMonthDateBounds,
  type BudgetExpenseTxInput,
  type BudgetItemProgress,
  type BudgetRowInput,
} from "@shared/lib/finance/budgets-math";
import {
  computeNextDueDate,
  estimateMonthlyEquivalent,
  type BillListItem,
} from "@shared/lib/finance/bills-math";
import {
  buildAnalyticsData,
  getAnalyticsStartDate,
  type AnalyticsCustomDateRange,
  type AnalyticsRange,
  type AnalyticsSummary,
} from "@shared/lib/finance/analytics-math";
import {
  buildReceiptStoragePath,
  isReceiptPathValidForWorkspace,
} from "@shared/lib/finance/receipts";
import {
  sanitizePostgrestSearch,
  transactionSchema,
  type TransactionFormValues,
} from "@shared/lib/validations/transaction";
import {
  categorySchema,
  categoryUpdateSchema,
  budgetSchema,
} from "@shared/lib/validations/category-budget";
import { billSchema, type BillInput } from "@shared/lib/validations/bill";
import type {
  AiInsightRow,
  BillStatus,
  CategoryRow,
  WorkspaceInvitationRow,
  WorkspaceRole,
} from "@shared/types/database";
import { resolveWorkspaceCurrency } from "./currency";
import { normalizeAiInsightRow } from "./insights-format";
import { getSupabaseClient } from "./supabase";

export const MOBILE_TX_PAGE_SIZE = 15;

export interface MobileCategoryOption {
  id: string;
  name: string;
  type: "income" | "expense";
  icon: string;
  color: string;
  is_system: boolean;
  is_archived: boolean;
}

export interface MobileTransactionItem {
  id: string;
  user_id: string;
  type: "income" | "expense";
  amount: number;
  currency: string;
  title: string;
  description: string | null;
  merchant: string | null;
  transaction_date: string;
  payment_method: string | null;
  category_id: string | null;
  receipt_path: string | null;
  created_at: string;
  category: Pick<CategoryRow, "id" | "name" | "icon" | "color" | "type"> | null;
}

const FULL_FETCH_BATCH_SIZE = 1000;
const FULL_FETCH_MAX_BATCHES = 20;

async function fetchAllWorkspaceTransactions(
  workspaceId: string,
  fromDate?: string | null
): Promise<RawDashboardTransactionRow[]> {
  const supabase = getSupabaseClient();
  const rows: RawDashboardTransactionRow[] = [];

  for (let batch = 0; batch < FULL_FETCH_MAX_BATCHES; batch += 1) {
    const offset = batch * FULL_FETCH_BATCH_SIZE;
    const to = offset + FULL_FETCH_BATCH_SIZE - 1;
    let query = supabase
      .from("transactions")
      .select(
        "id, type, amount, currency, description, merchant, transaction_date, payment_method, category:categories(id, name, color, icon)"
      )
      .eq("workspace_id", workspaceId)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, to);

    if (fromDate) {
      query = query.gte("transaction_date", fromDate);
    }

    const { data, error } = await query;
    if (error) {
      throw error;
    }

    const chunk = (data ?? []) as unknown as RawDashboardTransactionRow[];
    rows.push(...chunk);
    if (chunk.length < FULL_FETCH_BATCH_SIZE) {
      break;
    }
  }

  return rows;
}

export async function fetchDashboardSummary(
  workspaceId: string
): Promise<FinancialDashboardSummary> {
  try {
    const supabase = getSupabaseClient();
    const refDate = localCalendarAsUtcDate();
    const currentMonthDate = `${getLocalMonthKey()}-01`;

    const [rows, overallBudgetRes] = await Promise.all([
      fetchAllWorkspaceTransactions(workspaceId),
      supabase
        .from("budgets")
        .select("limit_amount")
        .eq("workspace_id", workspaceId)
        .eq("month", currentMonthDate)
        .is("category_id", null)
        .maybeSingle(),
    ]);

    return buildFinancialDashboardSummary(
      rows,
      refDate,
      overallBudgetRes.data?.limit_amount ?? null
    );
  } catch {
    throw new Error("Unable to load dashboard summary.");
  }
}

export async function fetchWorkspaceCategories(
  workspaceId: string
): Promise<MobileCategoryOption[]> {
  const supabase = getSupabaseClient();
  const primary = await supabase
    .from("categories")
    .select("id, name, type, icon, color, is_system, is_archived")
    .or(`is_system.eq.true,workspace_id.eq.${workspaceId}`)
    .order("type", { ascending: true })
    .order("name", { ascending: true });

  if (!primary.error) {
    return ((primary.data ?? []) as Array<Omit<MobileCategoryOption, "is_archived"> & { is_archived?: boolean }>).map(
      (c) => ({ ...c, is_archived: Boolean(c.is_archived) })
    );
  }

  // Backward-compatible fallback if migration 0005_categories_archive.sql is not yet applied
  if (
    primary.error.code === "42703" ||
    primary.error.message.toLowerCase().includes("is_archived")
  ) {
    const fallback = await supabase
      .from("categories")
      .select("id, name, type, icon, color, is_system")
      .or(`is_system.eq.true,workspace_id.eq.${workspaceId}`)
      .order("type", { ascending: true })
      .order("name", { ascending: true });

    if (fallback.error) {
      throw new Error("Unable to load categories.");
    }

    return ((fallback.data ?? []) as Array<Omit<MobileCategoryOption, "is_archived">>).map(
      (c) => ({ ...c, is_archived: false })
    );
  }

  throw new Error("Unable to load categories.");
}

export async function createCustomCategory(params: {
  workspaceId: string;
  userId: string;
  name: string;
  type: "income" | "expense";
  color: string;
  icon?: string;
}): Promise<void> {
  const parsed = categorySchema.safeParse({
    name: params.name,
    type: params.type,
    color: params.color,
    icon: params.icon ?? "tag",
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid category.");
  }

  const existing = await fetchWorkspaceCategories(params.workspaceId);
  const normalizedName = parsed.data.name.trim().toLowerCase();
  const duplicate = existing.find(
    (c) =>
      c.type === parsed.data.type &&
      c.name.trim().toLowerCase() === normalizedName
  );
  if (duplicate) {
    throw new Error(
      `A ${parsed.data.type} category named "${duplicate.name}" already exists.`
    );
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase.from("categories").insert({
    workspace_id: params.workspaceId,
    name: parsed.data.name,
    type: parsed.data.type,
    color: parsed.data.color,
    icon: parsed.data.icon,
    is_system: false,
    created_by: params.userId,
  });

  if (error) {
    if (error.code === "23505") {
      throw new Error(
        `A ${parsed.data.type} category with this name already exists.`
      );
    }
    throw new Error("Could not create category.");
  }
}

export async function updateCustomCategory(params: {
  workspaceId: string;
  categoryId: string;
  type: "income" | "expense";
  name: string;
  color: string;
  icon: string;
}): Promise<void> {
  const parsed = categoryUpdateSchema.safeParse({
    name: params.name,
    color: params.color,
    icon: params.icon,
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid category.");
  }

  const existing = await fetchWorkspaceCategories(params.workspaceId);
  const normalizedName = parsed.data.name.trim().toLowerCase();
  const duplicate = existing.find(
    (c) =>
      c.id !== params.categoryId &&
      c.type === params.type &&
      c.name.trim().toLowerCase() === normalizedName
  );
  if (duplicate) {
    throw new Error(
      `Another ${params.type} category named "${duplicate.name}" already exists.`
    );
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("categories")
    .update({
      name: parsed.data.name,
      color: parsed.data.color,
      icon: parsed.data.icon,
    })
    .eq("id", params.categoryId)
    .eq("workspace_id", params.workspaceId)
    .eq("is_system", false);

  if (error) {
    if (error.code === "23505") {
      throw new Error("A category with this name already exists.");
    }
    throw new Error("Could not update custom category.");
  }
}

export async function archiveCustomCategory(
  workspaceId: string,
  categoryId: string,
  isArchived: boolean
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("categories")
    .update({ is_archived: isArchived })
    .eq("id", categoryId)
    .eq("workspace_id", workspaceId)
    .eq("is_system", false);

  if (error) {
    if (
      error.code === "42703" ||
      error.message.toLowerCase().includes("is_archived")
    ) {
      throw new Error(
        "Category archiving requires database migration 0005_categories_archive.sql."
      );
    }
    throw new Error("Could not update archive status for this category.");
  }
}

export async function deleteCustomCategory(
  workspaceId: string,
  categoryId: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const [txRes, budgetRes, billRes] = await Promise.all([
    supabase
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("category_id", categoryId),
    supabase
      .from("budgets")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("category_id", categoryId),
    supabase
      .from("bills_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("category_id", categoryId),
  ]);

  if (txRes.error || budgetRes.error || billRes.error) {
    throw new Error("Unable to verify whether this category is in use.");
  }

  const txCount = txRes.count ?? 0;
  const budgetCount = budgetRes.count ?? 0;
  const billCount = billRes.count ?? 0;
  if (txCount + budgetCount + billCount > 0) {
    throw new Error(
      `This category is in use (${txCount} transactions, ${budgetCount} budgets, ${billCount} bills). Archive it instead to preserve historical records.`
    );
  }

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId)
    .eq("workspace_id", workspaceId)
    .eq("is_system", false);

  if (error) {
    throw new Error("Only workspace owners or admins can delete custom categories.");
  }
}

export async function fetchPaginatedTransactions(params: {
  workspaceId: string;
  page: number;
  q?: string;
  type?: "all" | "income" | "expense";
  categoryId?: string;
  from?: string;
  to?: string;
}): Promise<{ items: MobileTransactionItem[]; totalCount: number; hasMore: boolean }> {
  const supabase = getSupabaseClient();
  const offset = (Math.max(1, params.page) - 1) * MOBILE_TX_PAGE_SIZE;

  let query = supabase
    .from("transactions")
    .select(
      "id, user_id, type, amount, currency, description, notes, merchant, transaction_date, payment_method, category_id, receipt_path, created_at, category:categories(id, name, icon, color, type)",
      { count: "exact" }
    )
    .eq("workspace_id", params.workspaceId);

  if (params.type && params.type !== "all") {
    query = query.eq("type", params.type);
  }
  if (params.categoryId && params.categoryId !== "all") {
    query = query.eq("category_id", params.categoryId);
  }
  if (params.from) {
    query = query.gte("transaction_date", params.from);
  }
  if (params.to) {
    query = query.lte("transaction_date", params.to);
  }
  const cleanSearch = sanitizePostgrestSearch(params.q ?? "");
  if (cleanSearch) {
    query = query.or(
      `description.ilike.%${cleanSearch}%,notes.ilike.%${cleanSearch}%,payment_method.ilike.%${cleanSearch}%,merchant.ilike.%${cleanSearch}%`
    );
  }

  const { data, count, error } = await query
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + MOBILE_TX_PAGE_SIZE - 1);

  if (error) {
    throw new Error("Unable to load transactions.");
  }

  const totalCount = count ?? 0;
  const items: MobileTransactionItem[] = (data ?? []).map((row) => {
    const rawCat = Array.isArray(row.category)
      ? row.category[0] ?? null
      : row.category ?? null;
    return {
      id: row.id,
      user_id: row.user_id,
      type: row.type,
      amount: parseAmount(row.amount),
      currency: row.currency,
      title: row.description,
      description: row.notes,
      merchant: row.merchant,
      transaction_date: row.transaction_date,
      payment_method: row.payment_method,
      category_id: row.category_id,
      receipt_path: row.receipt_path,
      created_at: row.created_at,
      category: rawCat,
    };
  });

  return {
    items,
    totalCount,
    hasMore: offset + items.length < totalCount,
  };
}

export async function saveTransaction(params: {
  id?: string;
  workspaceId: string;
  userId: string;
  workspaceCurrency: string;
  input: TransactionFormValues;
  previousReceiptPath?: string | null;
}): Promise<void> {
  const parsed = transactionSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Check transaction fields.");
  }

  if (
    parsed.data.receiptPath &&
    !isReceiptPathValidForWorkspace(parsed.data.receiptPath, params.workspaceId)
  ) {
    throw new Error("Invalid receipt reference for workspace.");
  }

  const supabase = getSupabaseClient();
  const payload = {
    category_id: parsed.data.categoryId,
    type: parsed.data.type,
    amount: parsed.data.amount,
    currency: resolveWorkspaceCurrency(params.workspaceCurrency),
    description: parsed.data.title,
    notes: parsed.data.description,
    transaction_date: parsed.data.transactionDate,
    payment_method: parsed.data.paymentMethod,
    receipt_path: parsed.data.receiptPath,
  };

  if (params.id) {
    const { error } = await supabase
      .from("transactions")
      .update(payload)
      .eq("id", params.id)
      .eq("workspace_id", params.workspaceId);

    if (error) {
      throw new Error("Unable to update transaction.");
    }

    if (
      params.previousReceiptPath &&
      params.previousReceiptPath !== parsed.data.receiptPath
    ) {
      await supabase.storage
        .from("receipts")
        .remove([params.previousReceiptPath])
        .catch(() => undefined);
    }
    return;
  }

  const { error } = await supabase.from("transactions").insert({
    ...payload,
    workspace_id: params.workspaceId,
    user_id: params.userId,
  });

  if (error) {
    throw new Error("Unable to add transaction.");
  }
}

export async function deleteTransactionRecord(params: {
  id: string;
  workspaceId: string;
  receiptPath: string | null;
}): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", params.id)
    .eq("workspace_id", params.workspaceId);

  if (error) {
    throw new Error("Unable to delete transaction.");
  }

  if (params.receiptPath) {
    await supabase.storage
      .from("receipts")
      .remove([params.receiptPath])
      .catch(() => undefined);
  }
}

export async function uploadReceiptImage(params: {
  workspaceId: string;
  userId: string;
  uri: string;
  fileName: string;
  mimeType: string;
}): Promise<string> {
  const response = await fetch(params.uri);
  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength > 5 * 1024 * 1024) {
    throw new Error("Receipt file must be 5 MB or smaller.");
  }

  const storagePath = buildReceiptStoragePath(
    params.workspaceId,
    params.userId,
    params.fileName
  );
  const supabase = getSupabaseClient();
  const { error } = await supabase.storage
    .from("receipts")
    .upload(storagePath, arrayBuffer, {
      contentType: params.mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error("Unable to upload receipt to storage.");
  }

  return storagePath;
}

export async function createReceiptSignedUrl(
  receiptPath: string,
  workspaceId: string
): Promise<string> {
  if (!isReceiptPathValidForWorkspace(receiptPath, workspaceId)) {
    throw new Error("Invalid receipt path.");
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.storage
    .from("receipts")
    .createSignedUrl(receiptPath, 120);

  if (error || !data?.signedUrl) {
    throw new Error("Unable to generate signed receipt URL.");
  }
  return data.signedUrl;
}

export interface CalendarDayMarker {
  income: number;
  expenses: number;
  count: number;
}

export async function fetchMonthTransactionMarkers(
  workspaceId: string,
  monthPrefix: string
): Promise<Record<string, CalendarDayMarker>> {
  const supabase = getSupabaseClient();
  const { monthDate, nextMonthDate } = getMonthDateBounds(monthPrefix);
  const seenIds = new Set<string>();
  const markers: Record<string, CalendarDayMarker> = {};

  for (let batch = 0; batch < FULL_FETCH_MAX_BATCHES; batch += 1) {
    const offset = batch * FULL_FETCH_BATCH_SIZE;
    const to = offset + FULL_FETCH_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from("transactions")
      .select("id, transaction_date, type, amount")
      .eq("workspace_id", workspaceId)
      .gte("transaction_date", monthDate)
      .lt("transaction_date", nextMonthDate)
      .order("transaction_date", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, to);

    if (error) {
      throw new Error("Unable to load monthly calendar markers.");
    }

    const rows = (data ?? []) as Array<{
      id: string;
      transaction_date: string;
      type: "income" | "expense";
      amount: number | string;
    }>;

    for (const row of rows) {
      if (row.id) {
        if (seenIds.has(row.id)) continue;
        seenIds.add(row.id);
      }
      const amt = parseAmount(row.amount);
      if (amt <= 0) continue;
      const entry =
        markers[row.transaction_date] ?? { income: 0, expenses: 0, count: 0 };
      entry.count += 1;
      if (row.type === "income") {
        entry.income = Math.round((entry.income + amt) * 100) / 100;
      } else {
        entry.expenses = Math.round((entry.expenses + amt) * 100) / 100;
      }
      markers[row.transaction_date] = entry;
    }

    if (rows.length < FULL_FETCH_BATCH_SIZE) {
      break;
    }
  }

  return markers;
}

export async function fetchWorkspaceBudgets(
  workspaceId: string,
  monthPrefix: string
): Promise<{
  overallBudget: BudgetItemProgress | null;
  categoryBudgets: BudgetItemProgress[];
  totalMonthlySpent: number;
  monthlyIncome: number;
  monthlyPlan: MonthlyBudgetPlanSummary;
}> {
  const supabase = getSupabaseClient();
  const { monthDate, nextMonthDate } = getMonthDateBounds(monthPrefix);

  const budgetsPromise = supabase
    .from("budgets")
    .select(
      "id, category_id, month, limit_amount, alert_threshold_pct, category:categories(id, name, color)"
    )
    .eq("workspace_id", workspaceId)
    .eq("month", monthDate);

  const txRows: BudgetExpenseTxInput[] = [];
  let txErr: unknown = null;

  for (let batch = 0; batch < FULL_FETCH_MAX_BATCHES; batch += 1) {
    const offset = batch * FULL_FETCH_BATCH_SIZE;
    const to = offset + FULL_FETCH_BATCH_SIZE - 1;
    const txRes = await supabase
      .from("transactions")
      .select("id, type, category_id, amount")
      .eq("workspace_id", workspaceId)
      .gte("transaction_date", monthDate)
      .lt("transaction_date", nextMonthDate)
      .order("transaction_date", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, to);

    if (txRes.error) {
      txErr = txRes.error;
      break;
    }
    const chunk = (txRes.data ?? []) as BudgetExpenseTxInput[];
    txRows.push(...chunk);
    if (chunk.length < FULL_FETCH_BATCH_SIZE) {
      break;
    }
  }

  const budgetsRes = await budgetsPromise;

  if (budgetsRes.error || txErr) {
    throw new Error("Unable to load monthly budgets.");
  }

  const seenIds = new Set<string>();
  let monthlyIncome = 0;
  for (const tx of txRows) {
    if (tx.id) {
      if (seenIds.has(tx.id)) continue;
      seenIds.add(tx.id);
    }
    if (tx.type === "income") {
      const amt = parseAmount(tx.amount);
      if (amt > 0) monthlyIncome += amt;
    }
  }
  monthlyIncome = Math.round(monthlyIncome * 100) / 100;

  const computed = computeBudgetProgressList(
    (budgetsRes.data ?? []) as unknown as BudgetRowInput[],
    txRows
  );

  return {
    ...computed,
    monthlyIncome,
    monthlyPlan: computeMonthlyBudgetPlan({
      monthKey: monthPrefix,
      monthlyIncome,
      monthlyExpenses: computed.totalMonthlySpent,
      overallBudgetLimit: computed.overallBudget?.limit_amount ?? null,
    }),
  };
}

export async function upsertWorkspaceBudget(params: {
  workspaceId: string;
  userId: string;
  categoryId: string | null;
  month: string;
  limitAmount: number;
  alertThresholdPct: number;
}): Promise<{ updated: boolean }> {
  const parsed = budgetSchema.safeParse({
    categoryId: params.categoryId,
    month: params.month,
    limitAmount: params.limitAmount,
    alertThresholdPct: params.alertThresholdPct,
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid budget.");
  }

  const { monthDate } = getMonthDateBounds(parsed.data.month);
  const supabase = getSupabaseClient();

  let existingQuery = supabase
    .from("budgets")
    .select("id")
    .eq("workspace_id", params.workspaceId)
    .eq("month", monthDate);

  existingQuery = parsed.data.categoryId
    ? existingQuery.eq("category_id", parsed.data.categoryId)
    : existingQuery.is("category_id", null);

  const { data: existing } = await existingQuery.maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from("budgets")
      .update({
        limit_amount: parsed.data.limitAmount,
        alert_threshold_pct: parsed.data.alertThresholdPct,
      })
      .eq("id", existing.id)
      .eq("workspace_id", params.workspaceId);
    if (error) throw new Error("Unable to update budget.");
    return { updated: true };
  }

  const { error } = await supabase.from("budgets").insert({
    workspace_id: params.workspaceId,
    category_id: parsed.data.categoryId,
    month: monthDate,
    limit_amount: parsed.data.limitAmount,
    alert_threshold_pct: parsed.data.alertThresholdPct,
    created_by: params.userId,
  });
  if (error) {
    if (error.code === "23505") {
      throw new Error(
        "A budget for this target and month already exists. Edit the existing budget instead."
      );
    }
    throw new Error("Unable to save budget.");
  }
  return { updated: false };
}

export async function deleteWorkspaceBudget(
  workspaceId: string,
  budgetId: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("budgets")
    .delete()
    .eq("id", budgetId)
    .eq("workspace_id", workspaceId);
  if (error) {
    throw new Error("Only workspace owners or admins can delete budgets.");
  }
}

export async function fetchWorkspaceBills(workspaceId: string): Promise<{
  items: BillListItem[];
  monthlyRecurringEstimate: number;
  dueSoonCount: number;
}> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("bills_subscriptions")
    .select(
      "id, name, vendor, kind, amount, currency, frequency, next_due_date, autopay, status, reminder_days_before, notes, category:categories(id, name, color)"
    )
    .eq("workspace_id", workspaceId)
    .order("next_due_date", { ascending: true });

  if (error) {
    throw new Error("Unable to load bills.");
  }

  const in7Days = getLocalIsoDate(
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  );

  let monthlyEstimate = 0;
  let dueSoonCount = 0;

  const items: BillListItem[] = (data ?? []).map((row) => {
    const amount = parseAmount(row.amount);
    const rawCat = Array.isArray(row.category)
      ? row.category[0] ?? null
      : row.category ?? null;
    if (row.status === "active") {
      monthlyEstimate += estimateMonthlyEquivalent(amount, row.frequency);
      if (row.next_due_date <= in7Days) dueSoonCount += 1;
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
  };
}

export async function createWorkspaceBill(params: {
  workspaceId: string;
  userId: string;
  workspaceCurrency: string;
  input: BillInput;
}): Promise<void> {
  const parsed = billSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid bill details.");
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase.from("bills_subscriptions").insert({
    workspace_id: params.workspaceId,
    category_id: parsed.data.categoryId,
    name: parsed.data.name,
    vendor: parsed.data.vendor,
    kind: parsed.data.kind,
    amount: parsed.data.amount,
    currency: resolveWorkspaceCurrency(params.workspaceCurrency),
    frequency: parsed.data.frequency,
    next_due_date: parsed.data.nextDueDate,
    autopay: parsed.data.autopay,
    status: "active",
    reminder_days_before: parsed.data.reminderDaysBefore,
    notes: parsed.data.notes,
    created_by: params.userId,
  });

  if (error) {
    throw new Error("Unable to create bill or subscription.");
  }
}

export async function markWorkspaceBillPaid(params: {
  workspaceId: string;
  userId: string;
  workspaceCurrency: string;
  bill: BillListItem;
}): Promise<string | null> {
  const supabase = getSupabaseClient();
  const today = getLocalIsoDate();

  const { error: txError } = await supabase.from("transactions").insert({
    workspace_id: params.workspaceId,
    user_id: params.userId,
    category_id: params.bill.category?.id ?? null,
    bill_id: params.bill.id,
    type: "expense",
    amount: params.bill.amount,
    currency: resolveWorkspaceCurrency(params.bill.currency, params.workspaceCurrency),
    description: params.bill.name,
    merchant: params.bill.vendor,
    transaction_date: today,
    payment_method: params.bill.autopay ? "bank" : null,
    is_recurring: params.bill.frequency !== "one_time",
    notes: `Recorded from ${params.bill.kind}: ${params.bill.name}`,
  });

  if (txError) {
    throw new Error("Unable to record bill payment.");
  }

  const nextDue = computeNextDueDate(
    params.bill.next_due_date,
    params.bill.frequency
  );
  const { error: updErr } = await supabase
    .from("bills_subscriptions")
    .update(nextDue ? { next_due_date: nextDue, status: "active" } : { status: "paid" })
    .eq("id", params.bill.id)
    .eq("workspace_id", params.workspaceId);

  if (updErr) {
    throw new Error("Payment logged, but due date failed to advance.");
  }

  return nextDue;
}

export async function updateWorkspaceBillStatus(
  workspaceId: string,
  billId: string,
  status: BillStatus
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("bills_subscriptions")
    .update({ status })
    .eq("id", billId)
    .eq("workspace_id", workspaceId);
  if (error) throw new Error("Unable to update bill status.");
}

export async function deleteWorkspaceBill(
  workspaceId: string,
  billId: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("bills_subscriptions")
    .delete()
    .eq("id", billId)
    .eq("workspace_id", workspaceId);
  if (error) {
    throw new Error("Only owners or admins can delete bills.");
  }
}

export async function fetchAnalyticsSummary(
  workspaceId: string,
  range: AnalyticsRange,
  customRange?: AnalyticsCustomDateRange
): Promise<AnalyticsSummary> {
  const supabase = getSupabaseClient();
  const refDate = localCalendarAsUtcDate();
  const currentMonthDate = `${getLocalMonthKey()}-01`;
  const customFrom = customRange?.from?.trim() || null;
  const rangeFrom = customFrom ?? getAnalyticsStartDate(range, refDate);
  const prevMonthStart = new Date(
    Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth() - 1, 1)
  )
    .toISOString()
    .slice(0, 10);
  const fetchFrom =
    rangeFrom && rangeFrom > prevMonthStart ? prevMonthStart : rangeFrom;

  try {
    const [rows, overallBudgetRes] = await Promise.all([
      fetchAllWorkspaceTransactions(
        workspaceId,
        customFrom ? null : fetchFrom
      ),
      supabase
        .from("budgets")
        .select("limit_amount")
        .eq("workspace_id", workspaceId)
        .eq("month", currentMonthDate)
        .is("category_id", null)
        .maybeSingle(),
    ]);
    return buildAnalyticsData(
      rows,
      range,
      refDate,
      customRange,
      overallBudgetRes.data?.limit_amount ?? null
    );
  } catch {
    throw new Error("Unable to load analytics.");
  }
}

export async function fetchAiInsightsList(
  workspaceId: string
): Promise<AiInsightRow[]> {
  const supabase = getSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (session?.expires_at && session.expires_at - nowSeconds < 60) {
    await supabase.auth.refreshSession().catch(() => undefined);
  }

  const { data, error } = await supabase
    .from("ai_insights")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    throw new Error("Unable to load saved AI insights from your workspace.");
  }

  return ((data ?? []) as AiInsightRow[]).map(normalizeAiInsightRow);
}

export interface MobileWorkspaceMember {
  id: string;
  user_id: string;
  role: WorkspaceRole;
  full_name: string | null;
  email: string;
}

export async function fetchWorkspaceMembersAndInvites(params: {
  workspaceId: string;
  userEmail: string;
  canViewSentInvites: boolean;
}): Promise<{
  members: MobileWorkspaceMember[];
  sentInvitations: WorkspaceInvitationRow[];
  incomingInvitations: WorkspaceInvitationRow[];
}> {
  const supabase = getSupabaseClient();
  const normalizedEmail = params.userEmail.trim().toLowerCase();

  const [membersRes, sentRes, incomingRes] = await Promise.all([
    supabase
      .from("workspace_members")
      .select("id, user_id, role, profile:profiles(full_name, email)")
      .eq("workspace_id", params.workspaceId),
    params.canViewSentInvites
      ? supabase
          .from("workspace_invitations")
          .select("*")
          .eq("workspace_id", params.workspaceId)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as WorkspaceInvitationRow[], error: null }),
    normalizedEmail
      ? supabase
          .from("workspace_invitations")
          .select("*")
          .eq("email", normalizedEmail)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as WorkspaceInvitationRow[], error: null }),
  ]);

  const members: MobileWorkspaceMember[] = (membersRes.data ?? []).map((m) => {
    const prof = Array.isArray(m.profile) ? m.profile[0] : m.profile;
    return {
      id: m.id,
      user_id: m.user_id,
      role: m.role,
      full_name: prof?.full_name ?? null,
      email: prof?.email ?? "Member",
    };
  });

  return {
    members,
    sentInvitations: (sentRes.data ?? []) as WorkspaceInvitationRow[],
    incomingInvitations: (incomingRes.data ?? []) as WorkspaceInvitationRow[],
  };
}
