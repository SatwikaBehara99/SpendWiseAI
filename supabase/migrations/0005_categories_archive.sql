-- SpendWise AI - Safe Category Archiving Support
-- Migration 0005: Adds backward-compatible is_archived flag for categories in use.

alter table public.categories
  add column if not exists is_archived boolean not null default false;

create index if not exists idx_categories_workspace_archived
  on public.categories(workspace_id, is_archived)
  where workspace_id is not null;
