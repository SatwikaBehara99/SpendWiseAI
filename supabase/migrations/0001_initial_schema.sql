-- SpendWise AI - Initial Database Schema
-- Compatible with Supabase PostgreSQL 15+

-- Extensions
create extension if not exists "pgcrypto";

-- Custom Enum Types
do $$ begin
  create type public.workspace_type as enum ('personal', 'family');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.workspace_role as enum ('owner', 'admin', 'member', 'viewer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.invitation_status as enum ('pending', 'accepted', 'revoked', 'expired');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.transaction_type as enum ('income', 'expense');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bill_kind as enum ('bill', 'subscription');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.recurrence_frequency as enum (
    'weekly',
    'biweekly',
    'monthly',
    'quarterly',
    'yearly',
    'one_time'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bill_status as enum ('active', 'paused', 'paid', 'cancelled');
exception when duplicate_object then null; end $$;

-- Shared updated_at trigger function
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. User Profiles (mirrors auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  default_currency text not null default 'USD',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- 2. Workspaces (Personal & Family finance spaces)
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  type public.workspace_type not null default 'personal',
  currency text not null default 'USD',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_workspaces_updated_at on public.workspaces;
create trigger set_workspaces_updated_at
  before update on public.workspaces
  for each row execute function public.handle_updated_at();

-- 3. Workspace Members
create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.workspace_role not null default 'member',
  joined_at timestamptz not null default timezone('utc', now()),
  unique (workspace_id, user_id)
);

create index if not exists idx_workspace_members_user_id on public.workspace_members(user_id);
create index if not exists idx_workspace_members_workspace_id on public.workspace_members(workspace_id);

-- 4. Workspace Invitations (Family member onboarding)
create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  role public.workspace_role not null default 'member' check (role <> 'owner'),
  invited_by uuid not null references public.profiles(id) on delete cascade,
  token uuid not null default gen_random_uuid() unique,
  status public.invitation_status not null default 'pending',
  expires_at timestamptz not null default (timezone('utc', now()) + interval '7 days'),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workspace_invitations_workspace on public.workspace_invitations(workspace_id);
create index if not exists idx_workspace_invitations_email on public.workspace_invitations(lower(email));

-- 5. Categories (System defaults have workspace_id IS NULL and is_system = true)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 50),
  type public.transaction_type not null,
  icon text not null default 'tag',
  color text not null default '#64748b',
  is_system boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  check (
    (is_system = true and workspace_id is null) or
    (is_system = false and workspace_id is not null)
  )
);

create unique index if not exists idx_categories_unique_system
  on public.categories(lower(name), type)
  where is_system = true;

create unique index if not exists idx_categories_unique_workspace
  on public.categories(workspace_id, lower(name), type)
  where workspace_id is not null;

-- 6. Bills & Subscriptions
create table if not exists public.bills_subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 100),
  vendor text,
  kind public.bill_kind not null default 'bill',
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'USD',
  frequency public.recurrence_frequency not null default 'monthly',
  next_due_date date not null,
  autopay boolean not null default false,
  status public.bill_status not null default 'active',
  reminder_days_before integer not null default 3 check (reminder_days_before >= 0 and reminder_days_before <= 60),
  notes text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_bills_workspace_due on public.bills_subscriptions(workspace_id, next_due_date);

drop trigger if exists set_bills_updated_at on public.bills_subscriptions;
create trigger set_bills_updated_at
  before update on public.bills_subscriptions
  for each row execute function public.handle_updated_at();

-- 7. Income & Expense Transactions
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete restrict,
  category_id uuid references public.categories(id) on delete set null,
  bill_id uuid references public.bills_subscriptions(id) on delete set null,
  type public.transaction_type not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'USD',
  description text not null check (char_length(trim(description)) between 1 and 200),
  merchant text,
  transaction_date date not null default current_date,
  payment_method text,
  notes text,
  receipt_path text,
  is_recurring boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_transactions_workspace_date on public.transactions(workspace_id, transaction_date desc);
create index if not exists idx_transactions_category on public.transactions(category_id);
create index if not exists idx_transactions_user on public.transactions(user_id);

drop trigger if exists set_transactions_updated_at on public.transactions;
create trigger set_transactions_updated_at
  before update on public.transactions
  for each row execute function public.handle_updated_at();

-- 8. Monthly Budgets (category_id IS NULL represents overall monthly workspace budget)
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  month date not null check (date_trunc('month', month)::date = month),
  limit_amount numeric(12, 2) not null check (limit_amount > 0),
  alert_threshold_pct integer not null default 80 check (alert_threshold_pct between 1 and 100),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique nulls not distinct (workspace_id, category_id, month)
);

create index if not exists idx_budgets_workspace_month on public.budgets(workspace_id, month);

drop trigger if exists set_budgets_updated_at on public.budgets;
create trigger set_budgets_updated_at
  before update on public.budgets
  for each row execute function public.handle_updated_at();

-- 9. AI Spending Insights (Generated server-side via Google Gemini API)
create table if not exists public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  summary text not null,
  recommendations jsonb not null default '[]'::jsonb,
  model text not null,
  created_at timestamptz not null default timezone('utc', now()),
  check (period_end >= period_start)
);

create index if not exists idx_ai_insights_workspace_created on public.ai_insights(workspace_id, created_at desc);

-- Auto-provision profile + personal workspace when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_workspace_id uuid;
  display_name text;
begin
  display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, 'User'), '@', 1)
  );

  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    display_name,
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  insert into public.workspaces (name, type, currency, created_by)
  values ('Personal Finance', 'personal', 'USD', new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner')
  on conflict (workspace_id, user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
