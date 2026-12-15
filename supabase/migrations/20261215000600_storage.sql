-- LIFEOS migration 0600: private storage bucket for health records.
-- Files are never public. Clients download through short-lived signed URLs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'health-records', 'health-records', false, 26214400,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'text/plain']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Objects must live under "<auth.uid()>/...".
create policy "health-records: read own files" on storage.objects
  for select to authenticated
  using (bucket_id = 'health-records' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "health-records: upload own files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'health-records' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "health-records: update own files" on storage.objects
  for update to authenticated
  using (bucket_id = 'health-records' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'health-records' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "health-records: delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'health-records' and (storage.foldername(name))[1] = (select auth.uid())::text);
