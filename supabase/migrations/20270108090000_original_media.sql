-- RELEASE ORDER: first the Edge Function feed-scan (it reads originals), then this. The app sends originals as soon as
-- this is in place, and an older feed-scan would let them through unread.
-- Original photos and videos in the feed. Every file of a post has a copy that all browsers can show (n.jpg, n.mp4)
-- and may have the untouched original next to it (n-hd.heic, n-hd.mov ...): full quality and HDR.
-- The free plan holds 1 GB, so originals have their own limit and the oldest ones go first; the copies stay.
update storage.buckets
set file_size_limit = 52428800, -- 50 MB, the most the free plan takes
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'video/mp4', 'video/webm', 'video/quicktime']
where id = 'feed-media';

create or replace function public.attach_feed_media(p_id uuid, p_media jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_at text := '^' || me::text || '/' || p_id::text || '/[0-9]';
  m jsonb;
  videos integer := 0;
begin
  if jsonb_typeof(p_media) <> 'array' or jsonb_array_length(p_media) not between 1 and 5 then raise exception 'Add 1 to 5 files'; end if;
  for m in select * from jsonb_array_elements(p_media) loop
    if coalesce((m ->> 'kind') not in ('photo', 'video'), true)
       or coalesce((m ->> 'path') !~ (v_at || '\.(jpg|png|webp|mp4|mov|webm)$'), true)
       or (m ? 'hd' and coalesce((m ->> 'hd') !~ (v_at || '-hd\.(jpg|heic|mp4|mov)$'), true)) then
      raise exception 'Those files do not belong to this post';
    end if;
    if (m ->> 'kind') = 'video' then videos := videos + 1; end if;
  end loop;
  if videos > 1 then raise exception 'One video per post'; end if;
  update public.feed_posts set media = p_media
  where id = p_id and author_id = me and status = 'pending' and media = '[]'::jsonb;
  if not found then raise exception 'Post not found'; end if;
end;
$$;

-- is there room for one more original? (700 MB for all of them together)
create function public.original_fits(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_name not like '%-hd.%' or coalesce(sum((o.metadata ->> 'size')::bigint), 0) < 700 * 1024 * 1024
  from storage.objects o where o.bucket_id = 'feed-media' and o.name like '%-hd.%';
$$;
revoke execute on function public.original_fits from public, anon;
grant execute on function public.original_fits to authenticated;

drop policy "Add files to my pending feed post" on storage.objects;
create policy "Add files to my pending feed post" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feed-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.unscanned_post((storage.foldername(name))[2])
    and public.feed_file_count((storage.foldername(name))[2]) < 10 -- 5 files, each with its original
    and public.original_fits(name)
  );

-- The daily clean-up also takes feed files: of posts that are gone, of stories that ended a day ago, and the oldest
-- originals once they pass 500 MB together.
alter function public.stale_files() rename to stale_other_files;
create function public.stale_files() returns table (bucket text, path text)
language sql security definer set search_path = '' as $$
  select f.bucket, f.path from public.stale_other_files() f
  union all
  (select 'feed-media', o.name::text
   from (select s.name, s.created_at, s.name like '%-hd.%' as original,
                sum((s.metadata ->> 'size')::bigint) filter (where s.name like '%-hd.%') over (order by s.created_at desc, s.name) as newer
         from storage.objects s where s.bucket_id = 'feed-media') o
   left join public.feed_posts p on p.id::text = split_part(o.name, '/', 2)
   where (o.created_at < now() - interval '1 day'
          and (p.id is null or p.status = 'deleted' or (p.is_story and p.expires_at < now() - interval '1 day')))
      or (o.original and o.newer > 500 * 1024 * 1024)
   order by o.created_at
   limit 500);
$$;
revoke execute on function public.stale_files, public.stale_other_files from public, anon, authenticated;
grant execute on function public.stale_files to service_role;
