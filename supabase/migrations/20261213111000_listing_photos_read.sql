-- Storage deletes need a read rule as well as a delete rule, so without this the app could not
-- remove to-let photos (removing returned no error but kept the files). Room photos are public
-- anyway (public bucket, shown on the ad), so signed-in people may read their entries.
create policy "Signed-in people read to-let photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'listing-photos');
