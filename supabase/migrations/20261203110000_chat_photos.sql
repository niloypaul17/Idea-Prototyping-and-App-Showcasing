-- Private bucket for photos sent in a request's chat.
-- Files are stored as <post id>/<random>.jpg; only the two people in that match can upload or view them.
-- The app compresses photos to ~200 KB before upload, and the bucket refuses anything over 1 MB.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-photos', 'chat-photos', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Match partners upload chat photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chat-photos'
    and public.is_participant(((storage.foldername(name))[1])::uuid)
  );

create policy "Match partners view chat photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-photos'
    and public.is_participant(((storage.foldername(name))[1])::uuid)
  );
