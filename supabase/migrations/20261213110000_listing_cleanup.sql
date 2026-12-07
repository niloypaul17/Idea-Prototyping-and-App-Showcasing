-- When someone deletes or closes their ad, the CVs people sent to it are deleted too
-- (src/lib/listingPhotos.ts). Before this, only the applicant could remove their CV.
create policy "Posters remove CVs sent to their own ad" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'cvs'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.is_listing_poster(((storage.foldername(name))[1])::uuid)
  );
