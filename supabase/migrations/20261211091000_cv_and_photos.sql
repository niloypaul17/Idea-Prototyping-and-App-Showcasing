-- 1. A CV on my profile (cvs/profile/<my id>.pdf), so applying for a job is one tap: the app copies it
--    to <listing id>/<my id>.pdf, the path apply_to_listing already checks.
-- 2. Photos on to-let ads (public bucket listing-photos/<listing id>/<n>.<ext>, images only, max 6).
--    The app removes them through the Storage API when the ad is deleted or marked done.

-- The old "open a CV" rule cast the folder name to a uuid, which fails for the new "profile" folder.
drop policy if exists "Applicants and the poster open a CV" on storage.objects;
create policy "Applicants and the poster open a CV" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'cvs'
    and (
      storage.filename(name) = (select auth.uid())::text || '.pdf'
      or (
        (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
        and public.is_listing_poster(((storage.foldername(name))[1])::uuid)
      )
    )
  );

create policy "I keep one CV on my profile" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'cvs' and name = 'profile/' || (select auth.uid())::text || '.pdf');
create policy "I replace my profile CV" on storage.objects
  for update to authenticated
  using (bucket_id = 'cvs' and name = 'profile/' || (select auth.uid())::text || '.pdf')
  with check (bucket_id = 'cvs' and name = 'profile/' || (select auth.uid())::text || '.pdf');

-- remember that I have one (the path is fixed; null = none)
create function public.set_profile_cv(p_has boolean)
returns void language sql security definer set search_path = '' as $$
  update public.profile_private
  set cv_path = case when p_has then 'profile/' || auth.uid()::text || '.pdf' end, updated_at = now()
  where user_id = auth.uid();
$$;
revoke execute on function public.set_profile_cv(boolean) from public, anon;
grant execute on function public.set_profile_cv(boolean) to authenticated;

-- ---------- to-let photos ----------
alter table public.listings add column photos text[] not null default '{}'
  check (cardinality(photos) <= 6);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 1572864, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Posters add photos to their own to-let ad" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and storage.filename(name) ~ '^[0-5]-[a-z0-9]{6,12}\.(jpg|jpeg|png|webp)$'
    and exists (
      select 1 from public.listings l
      where l.id::text = (storage.foldername(name))[1]
        and l.poster_id = (select auth.uid()) and l.kind = 'to_let'
    )
  );
create policy "Posters remove their ad photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.is_listing_poster(((storage.foldername(name))[1])::uuid)
  );

-- the photos array may hold only this ad's own files
create function public.listing_photos_guard()
returns trigger language plpgsql set search_path = '' as $$
declare p text;
begin
  foreach p in array new.photos loop
    if p !~ ('^' || new.id::text || '/[0-5]-[a-z0-9]{6,12}\.(jpg|jpeg|png|webp)$') then
      raise exception 'Photo not recognised';
    end if;
  end loop;
  if cardinality(new.photos) > 0 and new.kind <> 'to_let' then
    raise exception 'Only to-let ads have photos';
  end if;
  return new;
end;
$$;
create trigger listing_photos_guard before insert or update of photos on public.listings
  for each row execute function public.listing_photos_guard();
