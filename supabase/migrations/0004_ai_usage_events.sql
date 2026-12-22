-- SpendWise AI - Atomic AI Insight Usage Quota & Append-Only Audit Table
-- Migration 0004: Replaces deletable ai_insights quota counting with atomic RPC reservation.

do $$ begin
  create type public.ai_usage_status as enum ('reserved', 'succeeded', 'failed');
exception when duplicate_object then null; end $$;

create table if not exists public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status public.ai_usage_status not null default 'reserved',
  period_days integer not null check (period_days in (30, 60, 90)),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_ai_usage_events_user_created
  on public.ai_usage_events(user_id, created_at desc);

create index if not exists idx_ai_usage_events_workspace_created
  on public.ai_usage_events(workspace_id, created_at desc);

alter table public.ai_usage_events enable row level security;

-- Strict append-only table: no client INSERT, UPDATE, or DELETE permissions or policies.
revoke insert, update, delete on table public.ai_usage_events from public, anon, authenticated;
revoke select on table public.ai_usage_events from public, anon;
grant select on table public.ai_usage_events to authenticated;

drop policy if exists "Users or workspace admins can audit finalized AI usage events" on public.ai_usage_events;
create policy "Users or workspace admins can audit finalized AI usage events"
  on public.ai_usage_events for select
  to authenticated
  using (
    status <> 'reserved'
    and (
      user_id = auth.uid()
      or public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    )
  );

-- Atomically validates quotas, serializes concurrent bursts per user & workspace,
-- and inserts a 'reserved' usage slot before calling Google Gemini.
create or replace function public.reserve_ai_insight_quota(
  p_workspace_id uuid,
  p_period_days integer default 30
)
returns table (
  allowed boolean,
  event_id uuid,
  retry_after_seconds integer,
  reason text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_now timestamptz := now();
  v_latest_any timestamptz;
  v_user_hourly_count integer;
  v_user_oldest_hour timestamptz;
  v_user_failed_count integer;
  v_user_oldest_failed timestamptz;
  v_ws_daily_count integer;
  v_ws_oldest_day timestamptz;
  v_retry_seconds integer;
  v_new_event_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_workspace_id is null then
    raise exception 'Workspace is required';
  end if;

  if p_period_days not in (30, 60, 90) then
    raise exception 'Invalid period selection';
  end if;

  if not public.has_workspace_role(
    p_workspace_id,
    array['owner', 'admin', 'member']::public.workspace_role[]
  ) then
    raise exception 'Forbidden: insufficient workspace permissions';
  end if;

  -- Transaction-scoped advisory locks in fixed order (user -> workspace)
  -- serialize concurrent requests without deadlocks.
  perform pg_advisory_xact_lock(1, hashtext(v_user_id::text));
  perform pg_advisory_xact_lock(2, hashtext(p_workspace_id::text));

  -- 1. 30-second per-user cooldown (includes 'failed' attempts and fresh 'reserved' slots)
  select max(created_at)
  into v_latest_any
  from public.ai_usage_events
  where user_id = v_user_id
    and created_at > v_now - interval '30 seconds'
    and (
      status in ('succeeded', 'failed')
      or (status = 'reserved' and created_at > v_now - interval '5 minutes')
    );

  if v_latest_any is not null then
    v_retry_seconds := greatest(
      1,
      ceil(extract(epoch from ((v_latest_any + interval '30 seconds') - v_now)))::integer
    );
    return query select
      false,
      null::uuid,
      v_retry_seconds,
      format('Please wait %ss before generating another AI insight.', v_retry_seconds);
    return;
  end if;

  -- 2. Anti-abuse cap on repeated failed calls (max 5 failed attempts/hour)
  select count(*), min(created_at)
  into v_user_failed_count, v_user_oldest_failed
  from public.ai_usage_events
  where user_id = v_user_id
    and status = 'failed'
    and created_at > v_now - interval '1 hour';

  if v_user_failed_count >= 5 and v_user_oldest_failed is not null then
    v_retry_seconds := greatest(
      1,
      ceil(extract(epoch from ((v_user_oldest_failed + interval '1 hour') - v_now)))::integer
    );
    return query select
      false,
      null::uuid,
      v_retry_seconds,
      'Too many failed AI insight attempts. Please try again later.';
    return;
  end if;

  -- 3. 5 requests per user per hour across succeeded & active reserved slots
  select count(*), min(created_at)
  into v_user_hourly_count, v_user_oldest_hour
  from public.ai_usage_events
  where user_id = v_user_id
    and created_at > v_now - interval '1 hour'
    and (
      status = 'succeeded'
      or (status = 'reserved' and created_at > v_now - interval '5 minutes')
    );

  if v_user_hourly_count >= 5 and v_user_oldest_hour is not null then
    v_retry_seconds := greatest(
      1,
      ceil(extract(epoch from ((v_user_oldest_hour + interval '1 hour') - v_now)))::integer
    );
    return query select
      false,
      null::uuid,
      v_retry_seconds,
      'Hourly AI insight limit (5/hour) reached. Try again later.';
    return;
  end if;

  -- 4. 10 requests per workspace per 24 hours across all workspace members
  select count(*), min(created_at)
  into v_ws_daily_count, v_ws_oldest_day
  from public.ai_usage_events
  where workspace_id = p_workspace_id
    and created_at > v_now - interval '24 hours'
    and (
      status = 'succeeded'
      or (status = 'reserved' and created_at > v_now - interval '5 minutes')
    );

  if v_ws_daily_count >= 10 and v_ws_oldest_day is not null then
    v_retry_seconds := greatest(
      1,
      ceil(extract(epoch from ((v_ws_oldest_day + interval '24 hours') - v_now)))::integer
    );
    return query select
      false,
      null::uuid,
      v_retry_seconds,
      'Daily workspace AI insight limit (10/day) reached. Try again tomorrow.';
    return;
  end if;

  insert into public.ai_usage_events (workspace_id, user_id, status, period_days)
  values (p_workspace_id, v_user_id, 'reserved', p_period_days)
  returning id into v_new_event_id;

  return query select true, v_new_event_id, 0, null::text;
end;
$$;

revoke all on function public.reserve_ai_insight_quota(uuid, integer) from public, anon;
grant execute on function public.reserve_ai_insight_quota(uuid, integer) to authenticated;

-- Finalizes an in-flight 'reserved' slot once to 'succeeded' or 'failed'.
-- Already-finalized rows cannot be reverted to 'failed' to bypass quota.
create or replace function public.finalize_ai_usage_event(
  p_event_id uuid,
  p_status public.ai_usage_status
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_status not in ('succeeded', 'failed') then
    raise exception 'Final status must be succeeded or failed';
  end if;

  update public.ai_usage_events
  set
    status = p_status,
    completed_at = now()
  where id = p_event_id
    and user_id = v_user_id
    and status = 'reserved';

  return found;
end;
$$;

revoke all on function public.finalize_ai_usage_event(uuid, public.ai_usage_status) from public, anon;
grant execute on function public.finalize_ai_usage_event(uuid, public.ai_usage_status) to authenticated;
