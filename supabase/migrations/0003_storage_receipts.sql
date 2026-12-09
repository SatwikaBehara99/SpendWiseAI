-- SpendWise AI - Private Storage Bucket & RLS Policies for Receipts
-- Object path convention: <workspace_id>/<user_id>/<filename>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Workspace members can view receipt files" on storage.objects;
create policy "Workspace members can view receipt files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and public.is_workspace_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "Workspace members can upload receipt files" on storage.objects;
create policy "Workspace members can upload receipt files"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.has_workspace_role(
      ((storage.foldername(name))[1])::uuid,
      array['owner', 'admin', 'member']::public.workspace_role[]
    )
  );

drop policy if exists "Owners/admins or uploader can delete receipt files" on storage.objects;
create policy "Owners/admins or uploader can delete receipt files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and (
      public.has_workspace_role(
        ((storage.foldername(name))[1])::uuid,
        array['owner', 'admin']::public.workspace_role[]
      )
      or (
        (storage.foldername(name))[2] = auth.uid()::text
        and public.has_workspace_role(
          ((storage.foldername(name))[1])::uuid,
          array['member']::public.workspace_role[]
        )
      )
    )
  );
