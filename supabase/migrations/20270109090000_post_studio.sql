-- Post studio: songs on posts and stories, a chosen look for a post, a place for each photo, up to 10 files (3 of them
-- videos), and tagged people with their photo. The list of songs itself is in the next migration (made by scripts/songs.mjs).

-- ---------- songs ----------
-- Only CC0, public domain and CC BY: these may be used under photos and videos and cut to a part, if the credit is shown.
create table public.songs (
  id integer primary key,
  title text not null,
  artist text not null,
  licence text not null check (licence ~* '^(CC0|CC BY \d|Public domain)' and licence !~* '(NC|ND|SA)'),
  licence_url text not null default '',
  page text not null check (page like 'https://commons.wikimedia.org/%'),
  mp3 text not null check (mp3 like 'https://upload.wikimedia.org/%'),
  seconds integer not null check (seconds >= 25),
  words text not null default ''
);
alter table public.songs enable row level security; -- read through find_songs only
revoke all on public.songs from anon, authenticated;

create function public.find_songs(p_q text default '') returns table (id integer, title text, artist text, licence text, licence_url text, page text, mp3 text, seconds integer)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.artist, s.licence, s.licence_url, s.page, s.mp3, s.seconds
  from public.songs s
  where auth.uid() is not null
    -- every word must be found; with nothing typed: a new mix every day
    and not exists (select 1 from regexp_split_to_table(lower(trim(left(coalesce(p_q, ''), 60))), '\s+') w
                    where position(w in lower(s.title || ' ' || s.artist || ' ' || s.words)) = 0)
  order by (trim(coalesce(p_q, '')) <> '' and position(lower(trim(p_q)) in lower(s.title)) > 0) desc, md5(s.id::text || current_date::text)
  limit 40;
$$;

-- ---------- tags ----------
create function public.my_handshakes() returns table (id uuid, full_name text, avatar text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.avatar
  from public.handshake_links h join public.profiles p on p.id = case when h.a_id = auth.uid() then h.b_id else h.a_id end
  where auth.uid() in (h.a_id, h.b_id) and public.can_tag(auth.uid(), p.id) and public.is_handshaken(auth.uid(), p.id)
  order by p.full_name
  limit 200;
$$;

create or replace function public.post_social(p_post uuid, p_extras jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mentions', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.full_name, 'avatar', a.avatar, 'shook', public.is_handshaken(f.author_id, a.id))
                                           order by public.is_handshaken(f.author_id, a.id) desc, a.full_name)
                          from public.post_mentions m join public.profiles a on a.id = m.user_id join public.feed_posts f on f.id = m.post_id
                          where m.post_id = p_post), '[]'::jsonb),
    'going', (select count(*) from public.event_going g where g.post_id = p_post),
    'im_going', exists (select 1 from public.event_going g where g.post_id = p_post and g.user_id = auth.uid()),
    'tour', case when p_extras -> 'event' ->> 'kind' = 'tour' then
      case when public.is_tour_member((p_extras -> 'event' ->> 'ref')::uuid) then 'member'
           when exists (select 1 from public.tour_join_requests q where q.tour_id = (p_extras -> 'event' ->> 'ref')::uuid and q.user_id = auth.uid()) then 'asked'
           else 'none' end end);
$$;

-- ---------- look, places and song: checked and cleaned by set_post_extras ----------
create function public.clean_studio(p_extras jsonb, p_files integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  clean jsonb := '{}';
  v_places jsonb;
  v_names text;
  g jsonb := p_extras -> 'song';
  s public.songs;
  v_from numeric; v_len numeric;
begin
  if p_extras ->> 'look' in ('swipe', 'pile', 'ribbon', 'stairs', 'weave', 'kite', 'marigold', 'fan', 'tape', 'film', 'ticket') then
    clean := clean || jsonb_build_object('look', p_extras ->> 'look');
  end if;

  if jsonb_typeof(p_extras -> 'places') = 'array' then
    if jsonb_array_length(p_extras -> 'places') > p_files then raise exception 'There are more places than photos'; end if;
    select jsonb_agg(left(trim(coalesce(x, '')), 80) order by n) into v_places
    from jsonb_array_elements_text(p_extras -> 'places') with ordinality t(x, n);
    select string_agg(name, ' · ' order by first) into v_names
    from (select x as name, min(n) as first from jsonb_array_elements_text(v_places) with ordinality t(x, n) where x <> '' group by x) d;
    -- all places also go into "location": the AI check reads that one, and so do older versions of the app
    if v_names is not null then
      clean := clean || jsonb_build_object('places', v_places, 'location', concat_ws(' · ', nullif(left(trim(coalesce(p_extras ->> 'location', '')), 80), ''), v_names));
    end if;
  end if;

  if jsonb_typeof(g) = 'object' then
    select * into s from public.songs where id = (g ->> 'id')::integer;
    if s.id is null then raise exception 'That song is not in the list any more'; end if;
    if jsonb_typeof(g -> 'from') is distinct from 'number' or jsonb_typeof(g -> 'len') is distinct from 'number' then raise exception 'Choose a part of the song'; end if;
    v_len := least(greatest((g ->> 'len')::numeric, 5), 30);
    v_from := least(greatest((g ->> 'from')::numeric, 0), s.seconds - v_len);
    -- name, artist and licence always come from our list, never from the app
    clean := clean || jsonb_build_object('song', jsonb_build_object('id', s.id, 'title', s.title, 'artist', s.artist, 'licence', s.licence,
      'licence_url', s.licence_url, 'page', s.page, 'mp3', s.mp3, 'from', round(v_from, 1), 'len', round(v_len, 1), 'own', coalesce(g ->> 'own', '') = 'true'));
  end if;
  return clean;
end;
$$;

-- the body of the older function stays; its last step now also saves the cleaned studio choices
alter function public.set_post_extras(uuid, jsonb, uuid[]) rename to set_post_extras_base;
create function public.set_post_extras(p_id uuid, p_extras jsonb, p_mentions uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_files integer;
begin
  perform public.set_post_extras_base(p_id, p_extras, p_mentions); -- checks the author, that the post is new, and the rest
  select jsonb_array_length(media) into v_files from public.feed_posts where id = p_id;
  update public.feed_posts set extras = extras || public.clean_studio(coalesce(p_extras, '{}'), v_files) where id = p_id;
end;
$$;

-- ---------- up to 10 files, 3 of them videos ----------
alter table public.feed_posts drop constraint feed_posts_media_check;
alter table public.feed_posts add constraint feed_posts_media_check check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 10);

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
       or (m ? 'hd' and coalesce((m ->> 'hd') !~ (v_at || '-hd\.(jpg|heic|mp4|mov)$'), true)) then
      raise exception 'Those files do not belong to this post';
    end if;
    if (m ->> 'kind') = 'video' then videos := videos + 1; end if;
  end loop;
  if videos > 3 then raise exception 'Up to 3 videos per post'; end if;
  update public.feed_posts
  set media = (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', x -> 'kind', 'path', x -> 'path', 'hd', x -> 'hd')) order by n)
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
    and public.feed_file_count((storage.foldername(name))[2]) < 20 -- 10 files, each with its original
    and public.original_fits(name)
  );

revoke execute on function public.clean_studio, public.set_post_extras_base from public, anon, authenticated;
revoke execute on function public.find_songs, public.my_handshakes, public.set_post_extras from public, anon;
grant execute on function public.find_songs, public.my_handshakes, public.set_post_extras to authenticated;
