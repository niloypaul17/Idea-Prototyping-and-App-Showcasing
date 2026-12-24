-- 1. The AI check answers sooner: a post goes up as soon as its copies are read, and the untouched originals join it once
--    they are read too. Until then nobody but the author can open them.
-- 2. The author's choices "video without its sound" and "fill the screen or show the whole photo".
-- RELEASE ORDER: first this, then the Edge Function feed-scan (it calls the two new functions).

-- takes the originals off a post that is still being checked
create function public.hold_originals(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.feed_posts
  set media = (select jsonb_agg(x - 'hd' order by n) from jsonb_array_elements(media) with ordinality t(x, n))
  where id = p_id and status = 'pending' and jsonb_array_length(media) > 0;
$$;

-- the originals are read: put them back, or (with a reason) take the whole post down
create function public.settle_originals(p_id uuid, p_media jsonb, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_reason is not null then
    update public.feed_posts set status = 'rejected', reject_reason = left(p_reason, 200) where id = p_id and status = 'published';
  else
    update public.feed_posts f set media = p_media
    where f.id = p_id and f.status = 'published'
      -- the same files as before, only with their originals
      and f.media = (select jsonb_agg(x - 'hd' order by n) from jsonb_array_elements(p_media) with ordinality t(x, n));
  end if;
end;
$$;
revoke execute on function public.hold_originals, public.settle_originals from public, anon, authenticated;
grant execute on function public.hold_originals, public.settle_originals to service_role;

-- others can open only the files that belong to the post right now, so no original before it is read
drop policy "Read files of posts I may see" on storage.objects;
create policy "Read files of posts I may see" on storage.objects for select to authenticated
  using (
    bucket_id = 'feed-media'
    and ((storage.foldername(name))[1] = (select auth.uid())::text
         or exists (select 1 from public.feed_posts p
                    where p.id::text = (storage.foldername(objects.name))[2]
                      and (p.media @> jsonb_build_array(jsonb_build_object('path', objects.name)) or p.media @> jsonb_build_array(jsonb_build_object('hd', objects.name)))
                      and public.can_see_post(p.id)))
  );

-- sound and fit are cleaned like the look, the places and the song
alter function public.clean_studio(jsonb, integer) rename to clean_studio_base;
create function public.clean_studio(p_extras jsonb, p_files integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.clean_studio_base(p_extras, p_files)
    || case when p_extras -> 'mute' = 'true'::jsonb then '{"mute": true}'::jsonb else '{}'::jsonb end
    || case when p_extras ->> 'fit' in ('fill', 'whole') then jsonb_build_object('fit', p_extras ->> 'fit') else '{}'::jsonb end;
$$;
revoke execute on function public.clean_studio, public.clean_studio_base from public, anon, authenticated;
