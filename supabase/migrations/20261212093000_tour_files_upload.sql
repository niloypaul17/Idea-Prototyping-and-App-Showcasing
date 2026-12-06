-- Fix: sending a photo, voice note or file in a tour chat was refused ("permission denied for
-- function is_banned"). The upload rule asked is_banned(), which the app may not call (it answers
-- for any account). i_am_banned() answers only for the person asking, so the app may call it.

create function public.i_am_banned()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_banned(auth.uid());
$$;
revoke execute on function public.i_am_banned() from public, anon;
grant execute on function public.i_am_banned() to authenticated;

drop policy "Tour members upload chat files" on storage.objects;
create policy "Tour members upload chat files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tour-files' and public.tour_folder_member(name)
              and storage.filename(name) ~ '^[0-9a-f-]{36}\.[a-z0-9]{1,5}$'
              and not public.i_am_banned());
