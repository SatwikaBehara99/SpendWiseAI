export type WorkspaceType = "personal" | "family";
export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";
export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";
export type TransactionType = "income" | "expense";
export type BillKind = "bill" | "subscription";
export type RecurrenceFrequency =
  | "weekly"
  | "biweekly"
  | "monthly"
  | "quarterly"
  | "yearly"
  | "one_time";
export type BillStatus = "active" | "paused" | "paid" | "cancelled";

export interface ProfileRow {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  default_currency: string;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceRow {
  id: string;
  name: string;
  type: WorkspaceType;
  currency: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceMemberRow {
  id: string;
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  joined_at: string;
}

export interface WorkspaceInvitationRow {
  id: string;
  workspace_id: string;
  email: string;
  role: Exclude<WorkspaceRole, "owner">;
  invited_by: string;
  token: string;
  status: InvitationStatus;
  expires_at: string;
  created_at: string;
}

export interface CategoryRow {
  id: string;
  workspace_id: string | null;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  is_system: boolean;
  created_by: string | null;
  created_at: string;
}

export interface BillSubscriptionRow {
  id: string;
  workspace_id: string;
  category_id: string | null;
  name: string;
  vendor: string | null;
  kind: BillKind;
  amount: number;
  currency: string;
  frequency: RecurrenceFrequency;
  next_due_date: string;
  autopay: boolean;
  status: BillStatus;
  reminder_days_before: number;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface TransactionRow {
  id: string;
  workspace_id: string;
  user_id: string;
  category_id: string | null;
  bill_id: string | null;
  type: TransactionType;
  amount: number;
  currency: string;
  description: string;
  merchant: string | null;
  transaction_date: string;
  payment_method: string | null;
  notes: string | null;
  receipt_path: string | null;
  is_recurring: boolean;
  created_at: string;
  updated_at: string;
}

export interface BudgetRow {
  id: string;
  workspace_id: string;
  category_id: string | null;
  month: string;
  limit_amount: number;
  alert_threshold_pct: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface AiInsightRecommendation {
  title: string;
  detail: string;
  potential_monthly_savings?: number;
  priority: "high" | "medium" | "low";
}

export interface AiInsightRow {
  id: string;
  workspace_id: string;
  requested_by: string;
  period_start: string;
  period_end: string;
  summary: string;
  recommendations: AiInsightRecommendation[];
  model: string;
  created_at: string;
}
