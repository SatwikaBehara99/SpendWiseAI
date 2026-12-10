-- SpendWise AI - Row Level Security (RLS) Policies & Security Helpers

-- 1. Security Definer Membership & Role Helpers (prevents recursive RLS evaluation)
create or replace function public.is_workspace_member(ws_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = ws_id
      and wm.user_id = auth.uid()
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated;

create or replace function public.has_workspace_role(
  ws_id uuid,
  allowed_roles public.workspace_role[]
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = ws_id
      and wm.user_id = auth.uid()
      and wm.role = any(allowed_roles)
  );
$$;

revoke all on function public.has_workspace_role(uuid, public.workspace_role[]) from public, anon;
grant execute on function public.has_workspace_role(uuid, public.workspace_role[]) to authenticated;

create or replace function public.current_user_email()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(
    coalesce(
      (select p.email from public.profiles p where p.id = auth.uid()),
      auth.jwt() ->> 'email',
      ''
    )
  );
$$;

revoke all on function public.current_user_email() from public, anon;
grant execute on function public.current_user_email() to authenticated;

-- Automatically add creator as 'owner' when creating a new workspace
create or replace function public.handle_new_workspace()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (workspace_id, user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_workspace() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_workspace_created on public.workspaces;
create trigger on_workspace_created
  after insert on public.workspaces
  for each row execute function public.handle_new_workspace();

-- Secure RPC for accepting a pending workspace invitation
create or replace function public.accept_workspace_invitation(invite_token uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  invite_record public.workspace_invitations%rowtype;
  caller_id uuid;
  caller_email text;
begin
  caller_id := auth.uid();
  if caller_id is null then
    raise exception 'Authentication required';
  end if;

  caller_email := public.current_user_email();

  select *
  into invite_record
  from public.workspace_invitations
  where token = invite_token
    and status = 'pending'
    and expires_at > timezone('utc', now())
  for update;

  if not found then
    raise exception 'Invitation is invalid or expired';
  end if;

  if lower(invite_record.email) <> caller_email then
    raise exception 'Invitation email does not match signed-in user';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (invite_record.workspace_id, caller_id, invite_record.role)
  on conflict (workspace_id, user_id) do nothing;

  update public.workspace_invitations
  set status = 'accepted'
  where id = invite_record.id;

  return invite_record.workspace_id;
end;
$$;

revoke all on function public.accept_workspace_invitation(uuid) from public, anon;
grant execute on function public.accept_workspace_invitation(uuid) to authenticated;

-- 2. Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invitations enable row level security;
alter table public.categories enable row level security;
alter table public.bills_subscriptions enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.ai_insights enable row level security;

-- 3. Policies: profiles
drop policy if exists "Users can view own and co-member profiles" on public.profiles;
create policy "Users can view own and co-member profiles"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.workspace_members wm_self
      join public.workspace_members wm_other
        on wm_self.workspace_id = wm_other.workspace_id
      where wm_self.user_id = auth.uid()
        and wm_other.user_id = profiles.id
    )
  );

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- 4. Policies: workspaces
drop policy if exists "Members can view their workspaces" on public.workspaces;
create policy "Members can view their workspaces"
  on public.workspaces for select
  to authenticated
  using (public.is_workspace_member(id));

drop policy if exists "Authenticated users can create workspaces" on public.workspaces;
create policy "Authenticated users can create workspaces"
  on public.workspaces for insert
  to authenticated
  with check (created_by = auth.uid());

drop policy if exists "Owners and admins can update workspaces" on public.workspaces;
create policy "Owners and admins can update workspaces"
  on public.workspaces for update
  to authenticated
  using (public.has_workspace_role(id, array['owner', 'admin']::public.workspace_role[]))
  with check (public.has_workspace_role(id, array['owner', 'admin']::public.workspace_role[]));

drop policy if exists "Owners can delete family workspaces" on public.workspaces;
create policy "Owners can delete family workspaces"
  on public.workspaces for delete
  to authenticated
  using (
    type = 'family'
    and public.has_workspace_role(id, array['owner']::public.workspace_role[])
  );

-- 5. Policies: workspace_members
drop policy if exists "Members can view workspace membership list" on public.workspace_members;
create policy "Members can view workspace membership list"
  on public.workspace_members for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "Owners and admins can add members" on public.workspace_members;
create policy "Owners and admins can add members"
  on public.workspace_members for insert
  to authenticated
  with check (
    public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    and role <> 'owner'
    and exists (
      select 1
      from public.workspaces w
      where w.id = workspace_id
        and w.type = 'family'
    )
  );

drop policy if exists "Owners can update member roles" on public.workspace_members;
create policy "Owners can update member roles"
  on public.workspace_members for update
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner']::public.workspace_role[]))
  with check (public.has_workspace_role(workspace_id, array['owner']::public.workspace_role[]));

drop policy if exists "Owners/admins can remove members or non-owners can leave" on public.workspace_members;
create policy "Owners/admins can remove members or non-owners can leave"
  on public.workspace_members for delete
  to authenticated
  using (
    (
      public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
      and role <> 'owner'
    )
    or (user_id = auth.uid() and role <> 'owner')
  );

-- 6. Policies: workspace_invitations
drop policy if exists "Admins or invitees can view invitations" on public.workspace_invitations;
create policy "Admins or invitees can view invitations"
  on public.workspace_invitations for select
  to authenticated
  using (
    public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    or lower(email) = public.current_user_email()
  );

drop policy if exists "Owners and admins can create invitations" on public.workspace_invitations;
create policy "Owners and admins can create invitations"
  on public.workspace_invitations for insert
  to authenticated
  with check (
    invited_by = auth.uid()
    and public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    and exists (
      select 1
      from public.workspaces w
      where w.id = workspace_id
        and w.type = 'family'
    )
  );

drop policy if exists "Owners and admins can update invitations" on public.workspace_invitations;
create policy "Owners and admins can update invitations"
  on public.workspace_invitations for update
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]))
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]));

drop policy if exists "Owners and admins can delete invitations" on public.workspace_invitations;
create policy "Owners and admins can delete invitations"
  on public.workspace_invitations for delete
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]));

-- 7. Policies: categories
drop policy if exists "Users can view system and workspace categories" on public.categories;
create policy "Users can view system and workspace categories"
  on public.categories for select
  to authenticated
  using (
    is_system = true
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "Members can create workspace categories" on public.categories;
create policy "Members can create workspace categories"
  on public.categories for insert
  to authenticated
  with check (
    is_system = false
    and workspace_id is not null
    and created_by = auth.uid()
    and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[])
  );

drop policy if exists "Members can update workspace categories" on public.categories;
create policy "Members can update workspace categories"
  on public.categories for update
  to authenticated
  using (
    is_system = false
    and workspace_id is not null
    and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[])
  )
  with check (
    is_system = false
    and workspace_id is not null
    and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[])
  );

drop policy if exists "Owners and admins can delete workspace categories" on public.categories;
create policy "Owners and admins can delete workspace categories"
  on public.categories for delete
  to authenticated
  using (
    is_system = false
    and workspace_id is not null
    and public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
  );

-- 8. Policies: bills_subscriptions
drop policy if exists "Members can view bills and subscriptions" on public.bills_subscriptions;
create policy "Members can view bills and subscriptions"
  on public.bills_subscriptions for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "Members can create bills and subscriptions" on public.bills_subscriptions;
create policy "Members can create bills and subscriptions"
  on public.bills_subscriptions for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[])
    and (
      category_id is null
      or exists (
        select 1
        from public.categories c
        where c.id = category_id
          and (c.is_system = true or c.workspace_id = bills_subscriptions.workspace_id)
      )
    )
  );

drop policy if exists "Members can update bills and subscriptions" on public.bills_subscriptions;
create policy "Members can update bills and subscriptions"
  on public.bills_subscriptions for update
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[]))
  with check (
    public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[])
    and (
      category_id is null
      or exists (
        select 1
        from public.categories c
        where c.id = category_id
          and (c.is_system = true or c.workspace_id = bills_subscriptions.workspace_id)
      )
    )
  );

drop policy if exists "Owners and admins can delete bills and subscriptions" on public.bills_subscriptions;
create policy "Owners and admins can delete bills and subscriptions"
  on public.bills_subscriptions for delete
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]));

-- 9. Policies: transactions
drop policy if exists "Members can view workspace transactions" on public.transactions;
create policy "Members can view workspace transactions"
  on public.transactions for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "Members can create own transactions in workspace" on public.transactions;
create policy "Members can create own transactions in workspace"
  on public.transactions for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[])
    and (
      category_id is null
      or exists (
        select 1
        from public.categories c
        where c.id = category_id
          and (c.is_system = true or c.workspace_id = transactions.workspace_id)
      )
    )
    and (
      bill_id is null
      or exists (
        select 1
        from public.bills_subscriptions b
        where b.id = bill_id
          and b.workspace_id = transactions.workspace_id
      )
    )
  );

drop policy if exists "Owners/admins or transaction author can update transactions" on public.transactions;
create policy "Owners/admins or transaction author can update transactions"
  on public.transactions for update
  to authenticated
  using (
    public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    or (
      user_id = auth.uid()
      and public.has_workspace_role(workspace_id, array['member']::public.workspace_role[])
    )
  )
  with check (
    (
      public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
      or (
        user_id = auth.uid()
        and public.has_workspace_role(workspace_id, array['member']::public.workspace_role[])
      )
    )
    and (
      category_id is null
      or exists (
        select 1
        from public.categories c
        where c.id = category_id
          and (c.is_system = true or c.workspace_id = transactions.workspace_id)
      )
    )
    and (
      bill_id is null
      or exists (
        select 1
        from public.bills_subscriptions b
        where b.id = bill_id
          and b.workspace_id = transactions.workspace_id
      )
    )
  );

drop policy if exists "Owners/admins or transaction author can delete transactions" on public.transactions;
create policy "Owners/admins or transaction author can delete transactions"
  on public.transactions for delete
  to authenticated
  using (
    public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    or (
      user_id = auth.uid()
      and public.has_workspace_role(workspace_id, array['member']::public.workspace_role[])
    )
  );

-- 10. Policies: budgets
drop policy if exists "Members can view workspace budgets" on public.budgets;
create policy "Members can view workspace budgets"
  on public.budgets for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "Members can create workspace budgets" on public.budgets;
create policy "Members can create workspace budgets"
  on public.budgets for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[])
    and (
      category_id is null
      or exists (
        select 1
        from public.categories c
        where c.id = category_id
          and (c.is_system = true or c.workspace_id = budgets.workspace_id)
      )
    )
  );

drop policy if exists "Members can update workspace budgets" on public.budgets;
create policy "Members can update workspace budgets"
  on public.budgets for update
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[]))
  with check (
    public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[])
    and (
      category_id is null
      or exists (
        select 1
        from public.categories c
        where c.id = category_id
          and (c.is_system = true or c.workspace_id = budgets.workspace_id)
      )
    )
  );

drop policy if exists "Owners and admins can delete workspace budgets" on public.budgets;
create policy "Owners and admins can delete workspace budgets"
  on public.budgets for delete
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]));

-- 11. Policies: ai_insights
drop policy if exists "Members can view workspace AI insights" on public.ai_insights;
create policy "Members can view workspace AI insights"
  on public.ai_insights for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "Members can save workspace AI insights" on public.ai_insights;
create policy "Members can save workspace AI insights"
  on public.ai_insights for insert
  to authenticated
  with check (
    requested_by = auth.uid()
    and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']::public.workspace_role[])
  );

drop policy if exists "Owners/admins or requester can delete AI insights" on public.ai_insights;
create policy "Owners/admins or requester can delete AI insights"
  on public.ai_insights for delete
  to authenticated
  using (
    public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    or requested_by = auth.uid()
  );
