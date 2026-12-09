import type {
  BillSubscriptionRow,
  BudgetRow,
  CategoryRow,
  TransactionRow,
  WorkspaceRole,
  WorkspaceRow,
} from "./database";

export interface ActiveWorkspace extends WorkspaceRow {
  role: WorkspaceRole;
}

export interface TransactionWithCategory extends TransactionRow {
  category: Pick<CategoryRow, "id" | "name" | "icon" | "color" | "type"> | null;
}

export interface BudgetProgress extends BudgetRow {
  category: Pick<CategoryRow, "id" | "name" | "icon" | "color"> | null;
  spent_amount: number;
  utilization_pct: number;
}

export interface UpcomingBill extends BillSubscriptionRow {
  category: Pick<CategoryRow, "id" | "name" | "icon" | "color"> | null;
}
