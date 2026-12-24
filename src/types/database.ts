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
export type AiUsageStatus = "reserved" | "succeeded" | "failed";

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
  is_archived?: boolean;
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

export interface AiUsageEventRow {
  id: string;
  workspace_id: string;
  user_id: string;
  status: AiUsageStatus;
  period_days: number;
  created_at: string;
  completed_at: string | null;
}

type StrictRow<T> = {
  [K in keyof T]: T[K];
};

type StrictInsert<T, OptionalKeys extends keyof T> = {
  [K in Exclude<keyof T, OptionalKeys>]: T[K];
} & {
  [K in OptionalKeys]?: T[K];
};

type StrictUpdate<T> = {
  [K in keyof T]?: T[K];
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: StrictRow<ProfileRow>;
        Insert: StrictInsert<
          ProfileRow,
          "full_name" | "avatar_url" | "default_currency" | "created_at" | "updated_at"
        >;
        Update: StrictUpdate<ProfileRow>;
        Relationships: [];
      };
      workspaces: {
        Row: StrictRow<WorkspaceRow>;
        Insert: StrictInsert<
          WorkspaceRow,
          "id" | "type" | "currency" | "created_at" | "updated_at"
        >;
        Update: StrictUpdate<WorkspaceRow>;
        Relationships: [
          {
            foreignKeyName: "workspaces_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      workspace_members: {
        Row: StrictRow<WorkspaceMemberRow>;
        Insert: StrictInsert<WorkspaceMemberRow, "id" | "role" | "joined_at">;
        Update: StrictUpdate<WorkspaceMemberRow>;
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workspace_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      workspace_invitations: {
        Row: StrictRow<WorkspaceInvitationRow>;
        Insert: StrictInsert<
          WorkspaceInvitationRow,
          "id" | "role" | "token" | "status" | "expires_at" | "created_at"
        >;
        Update: StrictUpdate<WorkspaceInvitationRow>;
        Relationships: [
          {
            foreignKeyName: "workspace_invitations_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workspace_invitations_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: StrictRow<CategoryRow>;
        Insert: StrictInsert<
          CategoryRow,
          | "id"
          | "workspace_id"
          | "icon"
          | "color"
          | "is_system"
          | "is_archived"
          | "created_by"
          | "created_at"
        >;
        Update: StrictUpdate<CategoryRow>;
        Relationships: [
          {
            foreignKeyName: "categories_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "categories_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      bills_subscriptions: {
        Row: StrictRow<BillSubscriptionRow>;
        Insert: StrictInsert<
          BillSubscriptionRow,
          | "id"
          | "category_id"
          | "vendor"
          | "kind"
          | "currency"
          | "frequency"
          | "autopay"
          | "status"
          | "reminder_days_before"
          | "notes"
          | "created_at"
          | "updated_at"
        >;
        Update: StrictUpdate<BillSubscriptionRow>;
        Relationships: [
          {
            foreignKeyName: "bills_subscriptions_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bills_subscriptions_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bills_subscriptions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      transactions: {
        Row: StrictRow<TransactionRow>;
        Insert: StrictInsert<
          TransactionRow,
          | "id"
          | "category_id"
          | "bill_id"
          | "currency"
          | "merchant"
          | "transaction_date"
          | "payment_method"
          | "notes"
          | "receipt_path"
          | "is_recurring"
          | "created_at"
          | "updated_at"
        >;
        Update: StrictUpdate<TransactionRow>;
        Relationships: [
          {
            foreignKeyName: "transactions_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_bill_id_fkey";
            columns: ["bill_id"];
            isOneToOne: false;
            referencedRelation: "bills_subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      budgets: {
        Row: StrictRow<BudgetRow>;
        Insert: StrictInsert<
          BudgetRow,
          "id" | "category_id" | "alert_threshold_pct" | "created_at" | "updated_at"
        >;
        Update: StrictUpdate<BudgetRow>;
        Relationships: [
          {
            foreignKeyName: "budgets_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "budgets_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "budgets_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_insights: {
        Row: StrictRow<AiInsightRow>;
        Insert: StrictInsert<AiInsightRow, "id" | "recommendations" | "created_at">;
        Update: StrictUpdate<AiInsightRow>;
        Relationships: [
          {
            foreignKeyName: "ai_insights_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_insights_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_usage_events: {
        Row: StrictRow<AiUsageEventRow>;
        Insert: StrictInsert<AiUsageEventRow, "id" | "status" | "created_at" | "completed_at">;
        Update: StrictUpdate<AiUsageEventRow>;
        Relationships: [
          {
            foreignKeyName: "ai_usage_events_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_usage_events_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      accept_workspace_invitation: {
        Args: {
          invite_token: string;
        };
        Returns: string;
      };
      current_user_email: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      finalize_ai_usage_event: {
        Args: {
          p_event_id: string;
          p_status: AiUsageStatus;
        };
        Returns: boolean;
      };
      has_workspace_role: {
        Args: {
          ws_id: string;
          allowed_roles: WorkspaceRole[];
        };
        Returns: boolean;
      };
      is_workspace_member: {
        Args: {
          ws_id: string;
        };
        Returns: boolean;
      };
      reserve_ai_insight_quota: {
        Args: {
          p_workspace_id: string;
          p_period_days?: number;
        };
        Returns: Array<{
          allowed: boolean;
          event_id: string | null;
          retry_after_seconds: number;
          reason: string | null;
        }>;
      };
    };
    Enums: {
      workspace_type: WorkspaceType;
      workspace_role: WorkspaceRole;
      invitation_status: InvitationStatus;
      transaction_type: TransactionType;
      bill_kind: BillKind;
      recurrence_frequency: RecurrenceFrequency;
      bill_status: BillStatus;
      ai_usage_status: AiUsageStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};
