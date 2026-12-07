-- Profile photos. Each person may set one photo; it is made small on the phone (256 px JPEG) and kept
-- in the public "avatars" bucket under their own id: avatars/<user id>/<random>.jpg.
-- profiles.avatar holds that path, and may only point inside the person's own folder.
-- Free: a 256 px photo is about 20 KB, so even 10,000 people use about 200 MB of the free 1 GB.

alter table public.profiles
  add column avatar text check (avatar is null or avatar ~ ('^' || id::text || '/[a-z0-9]{8,16}\.jpg$'));

grant select (avatar) on public.profiles to authenticated;
grant update (avatar) on public.profiles to authenticated; -- the row rule "Users edit their own profile" still applies

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 307200, array['image/jpeg'])
on conflict (id) do nothing;

create policy "People add their own profile photo" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and storage.filename(name) ~ '^[a-z0-9]{8,16}\.jpg$'
  );
-- reading entries is needed to delete; the photos are public anyway (shown next to names)
create policy "Signed-in people read profile photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars');
create policy "People remove their own profile photo" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
