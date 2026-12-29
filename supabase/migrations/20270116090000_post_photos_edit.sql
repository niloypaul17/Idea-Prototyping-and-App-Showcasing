-- Photos and videos of a post can be changed after it is up, and carry stickers, words, drawings and a filter (owner, 29 Dec).
-- extras.dress has one entry for each file: {filter, overlays}. The files themselves stay as they are.
create or replace function pg_temp.change(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn::regproc);
begin
  if (length(d) - length(replace(d, p_old, ''))) <> length(p_old) then raise exception '% has changed, check this migration', p_fn; end if;
  execute replace(d, p_old, p_new);
end $$;

create function public.clean_dress(p_dress jsonb, p_files integer) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare d jsonb; one jsonb; clean jsonb := '[]'; used boolean := false;
begin
  if p_dress is null or jsonb_typeof(p_dress) <> 'array' then return null; end if;
  if jsonb_array_length(p_dress) > p_files then raise exception 'Those stickers or words cannot be used'; end if;
  for d in select x from jsonb_array_elements(p_dress) with ordinality t(x, n) order by n loop
    one := '{}';
    if d ->> 'filter' in ('warm', 'cool', 'mono', 'faded', 'vivid') then one := one || jsonb_build_object('filter', d ->> 'filter'); end if;
    if coalesce(d -> 'overlays', '[]') <> '[]'::jsonb then
      if length((d -> 'overlays')::text) > 16000 or not public.valid_overlays(d -> 'overlays') then raise exception 'Those stickers or words cannot be used'; end if;
      if exists (select 1 from jsonb_array_elements(d -> 'overlays') o where o ->> 't' not in ('text', 'sticker', 'pen')) then raise exception 'Those stickers or words cannot be used'; end if;
      one := one || jsonb_build_object('overlays', d -> 'overlays');
    end if;
    used := used or one <> '{}'::jsonb;
    clean := clean || jsonb_build_array(one);
  end loop;
  return case when used then clean end;
end $$;
revoke all on function public.clean_dress(jsonb, integer) from public, anon, authenticated;

-- new posts: saved with the other choices; every file has its own room for a drawing
select pg_temp.change('public.set_post_extras_base', 'length(e::text) > 16000', $x$length((e - 'dress')::text) > 16000$x$);
select pg_temp.change('public.clean_studio_base', '  return clean;', $x$  return clean || jsonb_strip_nulls(jsonb_build_object('dress', public.clean_dress(p_extras -> 'dress', p_files)));$x$);

-- files added later have longer numbers as their name (a moment in time), so they never meet an old name
select pg_temp.change('public.attach_feed_media', $x$'/' || p_id::text || '/'$x$, $x$'/' || p_id::text || '/[0-9]{0,15}'$x$);

-- A file may join a post that is up. Nobody but its author sees it before it is part of the post, and that is after the check.
-- A name the post uses already is refused: a checked file can never be replaced.
create function public.can_add_later(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select p_name ~ '/[0-9]{13,15}[^/]*$' and exists (
    select 1 from public.feed_posts p
    where p.id::text = split_part(p_name, '/', 2) and p.author_id = auth.uid() and p.status = 'published' and not p.is_story
      and position(p_name in p.media::text || coalesce(p.held::text, '')) = 0) and not public.is_banned(auth.uid());
$$;
revoke all on function public.can_add_later(text) from public, anon;
grant execute on function public.can_add_later(text) to authenticated;
drop policy "Add files to my pending feed post" on storage.objects;
create policy "Add files to my pending feed post" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feed-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (public.unscanned_post((storage.foldername(name))[2]) or public.can_add_later(name))
    and public.feed_file_count((storage.foldername(name))[2]) < 150
  );

-- a post that is checked again keeps its time, and tagged people hear of it only once
select pg_temp.change('public.publish_checked', 'published_at = now()', 'published_at = coalesce(published_at, now())');
drop trigger feed_posts_published on public.feed_posts;
create trigger feed_posts_published after update of status on public.feed_posts
  for each row when (old.status = 'pending' and new.status = 'published' and old.published_at is null) execute function public.feed_notify_mentions();

-- how often somebody let a changed post be checked again (the free AI has a limit)
create table public.post_rechecks (user_id uuid not null references auth.users (id) on delete cascade, at timestamptz not null default now());
create index post_rechecks_user on public.post_rechecks (user_id, at);
alter table public.post_rechecks enable row level security;
revoke all on public.post_rechecks from anon, authenticated;

drop function public.edit_feed_post(uuid, text, text, uuid);
-- p_media: the files in their new order, null: unchanged. One that is there already needs only its path. p_dress: one for each file.
-- New files, new drawings and a blurred post are checked (again): until then only the author sees the post.
create function public.edit_feed_post(p_id uuid, p_body text, p_audience text, p_circle uuid default null, p_media jsonb default null, p_dress jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid(); v public.feed_posts; v_body text := trim(coalesce(p_body, ''));
  v_old jsonb; v_media jsonb; v_extras jsonb; v_dress jsonb; v_places jsonb; v_was text; v_now text; v_typed text;
  v_check boolean := false;
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  select * into v from public.feed_posts where id = p_id and author_id = me and status = 'published' and not is_story for update;
  if not found then raise exception 'Post not found'; end if;
  if p_audience is null or p_audience not in ('public', 'community', 'handshake', 'private') then raise exception 'Pick who can see this post'; end if;
  if char_length(v_body) > 2000 then raise exception 'Keep the post under 2000 characters'; end if;
  if p_audience = 'community' and (v.audience <> 'community' or p_circle is distinct from v.circle_id) then
    if p_circle is null then raise exception 'Pick a community'; end if;
    if not public.is_member(p_circle) then raise exception 'Join this community first'; end if;
    v.circle_id := p_circle;
  end if;

  v_old := coalesce(v.held, v.media); -- held: with the originals that are still being read
  v_media := v.media;
  v_extras := v.extras;
  if p_media is not null then
    if jsonb_typeof(p_media) <> 'array' then raise exception 'Those files do not belong to this post'; end if;
    if (select count(distinct x ->> 'path') <> count(*) from jsonb_array_elements(p_media) x) then raise exception 'Those files do not belong to this post'; end if;
    -- what is there already comes from the database, never from the app
    select coalesce(jsonb_agg(coalesce(o.x, a.x) order by a.n), '[]'), coalesce(bool_or(o.x is null), false),
           jsonb_agg(coalesce(v.extras -> 'places' ->> (o.n - 1)::integer, '') order by a.n)
      into v_media, v_check, v_places
    from jsonb_array_elements(p_media) with ordinality a(x, n)
    left join jsonb_array_elements(v_old) with ordinality o(x, n) on o.x ->> 'path' = a.x ->> 'path';
    if v_check and exists (select 1 from jsonb_array_elements(v_media) x where not exists (select 1 from storage.objects s where s.bucket_id = 'feed-media' and s.name = x ->> 'path')) then
      raise exception 'The upload did not work. Try again.';
    end if;
    v_check := v_media <> '[]'::jsonb and (v_check or v.held is not null or v.extras ? 'blur');

    if v.extras ? 'places' then -- the names of the photos also stand in "location", after what the author typed there
      select string_agg(name, ' · ' order by first) into v_was from (select x as name, min(n) as first from jsonb_array_elements_text(v.extras -> 'places') with ordinality t(x, n) where x <> '' group by x) d;
      select string_agg(name, ' · ' order by first) into v_now from (select x as name, min(n) as first from jsonb_array_elements_text(coalesce(v_places, '[]')) with ordinality t(x, n) where x <> '' group by x) d;
      v_typed := case when v.extras ->> 'location' like '% · ' || v_was then left(v.extras ->> 'location', -char_length(' · ' || v_was)) end;
      v_extras := v_extras - 'places' - 'location' || jsonb_strip_nulls(jsonb_build_object('places', case when v_now is not null then v_places end, 'location', nullif(concat_ws(' · ', v_typed, v_now), '')));
    end if;
    if v_media = '[]'::jsonb then v_extras := v_extras - 'blur' - 'checked' - 'look' - 'filter' - 'mute'; end if;
  end if;
  if v_body = '' and v_media = '[]'::jsonb then raise exception 'Write something first'; end if;

  if p_dress is not null or p_media is not null then
    v_dress := public.clean_dress(p_dress, jsonb_array_length(v_media));
    v_check := v_check or exists ( -- a drawing nobody has looked at
      select 1 from jsonb_array_elements(coalesce(v_dress, '[]')) d, jsonb_array_elements(coalesce(d -> 'overlays', '[]')) o
      where o ->> 't' = 'pen' and not exists (
        select 1 from jsonb_array_elements(coalesce(v.extras -> 'dress', '[]')) d2, jsonb_array_elements(coalesce(d2 -> 'overlays', '[]')) o2 where o2 -> 'p' = o -> 'p'));
    v_extras := v_extras - 'dress' || jsonb_strip_nulls(jsonb_build_object('dress', v_dress));
  end if;

  if v_check then
    delete from public.post_rechecks where at < now() - interval '1 day';
    if (select count(*) from public.post_rechecks where user_id = me and at > now() - interval '1 hour') >= 10 then raise exception 'Too many posts checked this hour'; end if;
    insert into public.post_rechecks (user_id) values (me);
    v_extras := v_extras - 'blur' - 'checked';
    if p_media is null then v_media := v_old; end if; -- the originals are read again as well
  end if;

  perform set_config('haatmilao.checker', 'on', true); -- past the lock on checked posts
  if v_check or p_media is not null then
    delete from public.scan_files where post_id = p_id;
    delete from public.jobs where kind = 'scan' and payload ->> 'post' = p_id::text and leased_until is null;
    update public.feed_posts set status = 'pending', scan_tries = 0, media = '[]', held = null where id = p_id;
    if v_media <> '[]'::jsonb then perform public.attach_feed_media(p_id, v_media); end if; -- the same rules as for a new post
  end if;
  update public.feed_posts set body = v_body, audience = p_audience, circle_id = v.circle_id, extras = v_extras || jsonb_build_object('edited', now()),
    status = case when v_check then 'pending' else 'published' end
  where id = p_id returning extras into v_extras;
  if not v_check then update public.feed_posts set scan_tries = v.scan_tries where id = p_id; end if;
  perform set_config('haatmilao.checker', '', true);
  return v_extras;
end $$;
revoke all on function public.edit_feed_post(uuid, text, text, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.edit_feed_post(uuid, text, text, uuid, jsonb, jsonb) to authenticated;

-- files taken out of a post, and uploads of a change that was never saved, go after a day
select pg_temp.change('public.stale_files', $x$(p.id is null or p.status = 'deleted'$x$, $x$(p.id is null or p.status = 'deleted'
       or (p.status = 'published' and (p.extras ? 'edited' or o.name ~ '/[0-9]{13,15}[^/]*$') and position(o.name in p.media::text || coalesce(p.held::text, '')) = 0)$x$);
