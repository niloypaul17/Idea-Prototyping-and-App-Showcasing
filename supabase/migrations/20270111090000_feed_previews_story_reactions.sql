-- 1. Every photo and video of a post may have a small picture (low) and its size (w, h): the feed shows that one first, so
--    it is there at once, and leaves the right room for it.
-- 2. Reactions on stories: which one I gave, and for the author who gave which.
-- RELEASE ORDER: first the Edge Function feed-scan (it reads the small pictures too), then this. The other way round a
-- small picture could be seen that the AI never looked at.

create or replace function public.attach_feed_media(p_id uuid, p_media jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_at text := '^' || me::text || '/' || p_id::text || '/[0-9]';
  m jsonb;
  videos integer := 0;
begin
  if jsonb_typeof(p_media) <> 'array' or jsonb_array_length(p_media) not between 1 and 10 then raise exception 'Add 1 to 10 files'; end if;
  for m in select * from jsonb_array_elements(p_media) loop
    if coalesce((m ->> 'kind') not in ('photo', 'video'), true)
       or coalesce((m ->> 'path') !~ (v_at || '\.(jpg|png|webp|mp4|mov|webm)$'), true)
       or (m ? 'hd' and coalesce((m ->> 'hd') !~ (v_at || '-hd\.(jpg|heic|mp4|mov)$'), true))
       or (m ? 'low' and coalesce((m ->> 'low') !~ (v_at || '-s\.jpg$'), true)) then
      raise exception 'Those files do not belong to this post';
    end if;
    if (m ? 'w' or m ? 'h') and not (coalesce(m ->> 'w', '') ~ '^[1-9][0-9]{0,4}$' and coalesce(m ->> 'h', '') ~ '^[1-9][0-9]{0,4}$') then
      raise exception 'That size cannot be right';
    end if;
    if (m ->> 'kind') = 'video' then videos := videos + 1; end if;
  end loop;
  if videos > 3 then raise exception 'Up to 3 videos per post'; end if;
  update public.feed_posts
  set media = (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', x -> 'kind', 'path', x -> 'path', 'hd', x -> 'hd', 'low', x -> 'low',
                                                                     'w', (x ->> 'w')::integer, 'h', (x ->> 'h')::integer)) order by n)
               from jsonb_array_elements(p_media) with ordinality t(x, n)) -- nothing else is kept: the AI check would not read it
  where id = p_id and author_id = me and status = 'pending' and media = '[]'::jsonb;
  if not found then raise exception 'Post not found'; end if;
end;
$$;

drop policy "Add files to my pending feed post" on storage.objects;
create policy "Add files to my pending feed post" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feed-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.unscanned_post((storage.foldername(name))[2])
    and public.feed_file_count((storage.foldername(name))[2]) < 30 -- 10 files, each with its original and its small picture
    and public.original_fits(name)
  );

drop policy "Read files of posts I may see" on storage.objects;
create policy "Read files of posts I may see" on storage.objects for select to authenticated
  using (
    bucket_id = 'feed-media'
    and ((storage.foldername(name))[1] = (select auth.uid())::text
         or exists (select 1 from public.feed_posts p
                    where p.id::text = (storage.foldername(objects.name))[2]
                      and (p.media @> jsonb_build_array(jsonb_build_object('path', objects.name))
                           or p.media @> jsonb_build_array(jsonb_build_object('low', objects.name))
                           or p.media @> jsonb_build_array(jsonb_build_object('hd', objects.name)))
                      and public.can_see_post(p.id)))
  );

-- ---------- reactions on stories ----------
-- the same list as before, with my own reaction at the end
drop function public.stories_list();
create function public.stories_list() returns table (id uuid, author_id uuid, author_name text, author_avatar text, media jsonb, body text,
                                                    created_at timestamptz, expires_at timestamptz, status text, seen boolean, extras jsonb, social jsonb, my_reaction text)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or public.is_banned(me) then return; end if;
  return query
    select p.id, p.author_id, a.full_name, a.avatar, p.media, p.body, p.created_at, p.expires_at, p.status,
           (p.author_id = me or exists (select 1 from public.story_views v where v.story_id = p.id and v.viewer_id = me)),
           p.extras, public.post_social(p.id, p.extras),
           (select r.kind from public.feed_reactions r where r.post_id = p.id and r.user_id = me)
    from public.feed_posts p join public.profiles a on a.id = p.author_id
    where p.is_story and p.expires_at > now() and jsonb_array_length(p.media) = 1
      and public.can_see_post(p.id)
      and (p.author_id = me or public.is_member(p.circle_id) or public.is_following(me, p.author_id) or public.is_handshaken(me, p.author_id))
    order by (p.author_id = me) desc, 10 asc, p.created_at desc
    limit 80;
end;
$$;

-- for the author only: who saw it, and what they gave
drop function public.story_viewers(uuid);
create function public.story_viewers(p_id uuid) returns table (user_id uuid, full_name text, avatar text, seen_at timestamptz, reaction text)
language sql stable security definer set search_path = '' as $$
  select v.viewer_id, a.full_name, a.avatar, v.seen_at, r.kind
  from public.story_views v join public.profiles a on a.id = v.viewer_id
  left join public.feed_reactions r on r.post_id = v.story_id and r.user_id = v.viewer_id
  where v.story_id = p_id and exists (select 1 from public.feed_posts p where p.id = p_id and p.author_id = auth.uid() and p.is_story)
  order by (r.kind is null), v.seen_at desc limit 200;
$$;
revoke execute on function public.stories_list, public.story_viewers from public, anon;
grant execute on function public.stories_list, public.story_viewers to authenticated;

-- a story is not called a post, and it is watched on Home
create or replace function public.on_feed_reaction() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_author uuid; v_story boolean;
begin
  select author_id, is_story into v_author, v_story from public.feed_posts where id = new.post_id;
  perform public.notify_once(v_author, new.user_id, 'like', 'New reaction',
    case when v_story then ' reacted to your story.' else ' reacted to your post.' end,
    case when v_story then '/' else '/feed/' || new.post_id::text end);
  return new;
end;
$$;
