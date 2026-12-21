import { NextResponse, type NextRequest } from "next/server";
import { resolveApiAuthContext } from "@/lib/supabase/api-auth";
import { buildCsvDocument } from "@/lib/csv";
import { resolveWorkspaceCurrency } from "@/lib/utils";
import { parseAmount } from "@/lib/finance/summary";
import {
  sanitizePostgrestSearch,
  transactionFilterSchema,
} from "@/lib/validations/transaction";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const auth = await resolveApiAuthContext(
    request,
    searchParams.get("workspaceId")
  );

  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const filters = transactionFilterSchema.parse({
    q: searchParams.get("q") ?? "",
    type: searchParams.get("type") ?? "all",
    categoryId: searchParams.get("categoryId") ?? "all",
    from: searchParams.get("from") ?? "",
    to: searchParams.get("to") ?? "",
    page: 1,
  });

  let query = auth.supabase
    .from("transactions")
    .select(
      "transaction_date, type, description, amount, currency, payment_method, notes, category:categories(name)"
    )
    .eq("workspace_id", auth.activeWorkspace.id);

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
      `description.ilike.%${cleanSearch}%,notes.ilike.%${cleanSearch}%,payment_method.ilike.%${cleanSearch}%`
    );
  }

  const { data, error } = await query
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(5000);

  if (error) {
    return NextResponse.json(
      { error: "Unable to export transactions." },
      { status: 500 }
    );
  }

  const csvRows = (data ?? []).map((row) => {
    const cat = Array.isArray(row.category)
      ? row.category[0] ?? null
      : row.category ?? null;
    return {
      date: row.transaction_date,
      type: row.type,
      title: row.description,
      category: cat?.name ?? "Uncategorized",
      amount: parseAmount(row.amount).toFixed(2),
      currency: resolveWorkspaceCurrency(
        row.currency,
        auth.activeWorkspace.currency
      ),
      payment_method: row.payment_method ?? "",
      description: row.notes ?? "",
    };
  });

  const csvContent = buildCsvDocument(csvRows, [
    { key: "date", header: "Date" },
    { key: "type", header: "Type" },
    { key: "title", header: "Title" },
    { key: "category", header: "Category" },
    { key: "amount", header: "Amount" },
    { key: "currency", header: "Currency" },
    { key: "payment_method", header: "Payment Method" },
    { key: "description", header: "Description" },
  ]);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const safeWorkspaceSlug = auth.activeWorkspace.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "workspace";

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="spendwise-${safeWorkspaceSlug}-${dateStamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
