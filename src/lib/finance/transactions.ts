import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/finance/summary";
import {
  sanitizePostgrestSearch,
  type TransactionFilters,
} from "@/lib/validations/transaction";
import type { CategoryRow } from "@/types/database";

export const TRANSACTIONS_PAGE_SIZE = 10;

export interface WorkspaceCategoryOption {
  id: string;
  name: string;
  type: "income" | "expense";
  icon: string;
  color: string;
  is_system: boolean;
}

export interface TransactionListItem {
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

export interface PaginatedTransactionsResult {
  items: TransactionListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  error: string | null;
}

export const getWorkspaceCategories = cache(
  async (
    workspaceId: string
  ): Promise<{ categories: WorkspaceCategoryOption[]; error: string | null }> => {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("categories")
      .select("id, name, type, icon, color, is_system")
      .or(`is_system.eq.true,workspace_id.eq.${workspaceId}`)
      .order("type", { ascending: true })
      .order("name", { ascending: true });

    if (error) {
      return {
        categories: [],
        error: "Unable to load categories right now.",
      };
    }

    return {
      categories: (data ?? []) as WorkspaceCategoryOption[],
      error: null,
    };
  }
);

export async function getPaginatedTransactions(
  workspaceId: string,
  filters: TransactionFilters,
  pageSize = TRANSACTIONS_PAGE_SIZE
): Promise<PaginatedTransactionsResult> {
  const supabase = await createClient();

  let query = supabase
    .from("transactions")
    .select(
      "id, user_id, type, amount, currency, description, notes, merchant, transaction_date, payment_method, category_id, receipt_path, created_at, category:categories(id, name, icon, color, type)",
      { count: "exact" }
    )
    .eq("workspace_id", workspaceId);

  if (filters.type !== "all") {
    query = query.eq("type", filters.type);
  }

  if (filters.categoryId !== "all") {
    query = query.eq("category_id", filters.categoryId);
  }

  if (filters.from) {
    query = query.gte("transaction_date", filters.from);
  }

  if (filters.to) {
    query = query.lte("transaction_date", filters.to);
  }

  const cleanSearch = sanitizePostgrestSearch(filters.q);
  if (cleanSearch) {
    query = query.or(
      `description.ilike.%${cleanSearch}%,notes.ilike.%${cleanSearch}%,payment_method.ilike.%${cleanSearch}%,merchant.ilike.%${cleanSearch}%`
    );
  }

  const requestedPage = Math.max(1, filters.page);
  const offset = (requestedPage - 1) * pageSize;

  const { data, count, error } = await query
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (error) {
    return {
      items: [],
      totalCount: 0,
      page: 1,
      pageSize,
      totalPages: 1,
      error: "Unable to load transactions. Please try again.",
    };
  }

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(requestedPage, totalPages);

  // If user requested a page past the end (e.g., after deleting last item on page 2), fetch last valid page
  let rows = data ?? [];
  if (totalCount > 0 && requestedPage > totalPages) {
    const fallbackOffset = (safePage - 1) * pageSize;
    let fallbackQuery = supabase
      .from("transactions")
      .select(
        "id, user_id, type, amount, currency, description, notes, merchant, transaction_date, payment_method, category_id, receipt_path, created_at, category:categories(id, name, icon, color, type)"
      )
      .eq("workspace_id", workspaceId);

    if (filters.type !== "all") {
      fallbackQuery = fallbackQuery.eq("type", filters.type);
    }
    if (filters.categoryId !== "all") {
      fallbackQuery = fallbackQuery.eq("category_id", filters.categoryId);
    }
    if (filters.from) {
      fallbackQuery = fallbackQuery.gte("transaction_date", filters.from);
    }
    if (filters.to) {
      fallbackQuery = fallbackQuery.lte("transaction_date", filters.to);
    }
    if (cleanSearch) {
      fallbackQuery = fallbackQuery.or(
        `description.ilike.%${cleanSearch}%,notes.ilike.%${cleanSearch}%,payment_method.ilike.%${cleanSearch}%,merchant.ilike.%${cleanSearch}%`
      );
    }

    const fallbackRes = await fallbackQuery
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(fallbackOffset, fallbackOffset + pageSize - 1);

    rows = fallbackRes.data ?? [];
  }

  const items: TransactionListItem[] = rows.map((row) => {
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
    page: safePage,
    pageSize,
    totalPages,
    error: null,
  };
}
