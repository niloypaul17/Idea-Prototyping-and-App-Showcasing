-- The person who uploaded a to-let photo can always delete that file, even after the ad itself is
-- gone (otherwise a photo whose ad was deleted first could never be cleaned up).
create policy "Uploaders delete their own to-let photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-photos' and owner_id = (select auth.uid())::text);
