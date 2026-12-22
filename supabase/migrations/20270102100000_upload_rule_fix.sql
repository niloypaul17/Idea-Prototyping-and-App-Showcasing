-- The scan lock (20261230100000) wrote the feed upload rule again with a count that reads storage.objects from
-- inside a storage.objects rule. Postgres refuses that ("infinite recursion"), and because every upload checks all
-- rules, NO file could be uploaded in any part of the app. Same rule, with the counting function made for this
-- (20261228110000).
drop policy "Add files to my pending feed post" on storage.objects;
create policy "Add files to my pending feed post" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feed-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.unscanned_post((storage.foldername(name))[2])
    and public.feed_file_count((storage.foldername(name))[2]) < 5
  );
