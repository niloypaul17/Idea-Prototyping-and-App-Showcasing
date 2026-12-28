-- Videos of any length, kept untouched (Release 4, owner 27 Dec).
-- A file over 46 MB lies in parts: {"path": the first part, "parts": [{"p": path, "s": seconds}, ...]}; the original has
-- "hd" and "hdParts" the same way. The AI check of big files runs through the job queue, some files at a time. An original
-- waits in feed_posts.held until it is read, so nobody ever sees one that was not checked.
-- Nothing is deleted to make room any more. The only wall is the free 1 GB for all files together; the last 100 MB stay free.
-- RELEASE ORDER: this, then feed-scan and worker, then the website.

alter table public.jobs drop constraint jobs_kind_check;
alter table public.jobs add constraint jobs_kind_check check (kind in ('push', 'scan', 'file'));
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('mention', 'everyone', 'tour', 'admin', 'enquiry', 'feed_comment', 'people', 'like', 'share', 'message', 'help', 'job', 'game', 'event_soon', 'call', 'post'));
create or replace function public.notification_switch(p_kind text) returns text language sql immutable set search_path = '' as $$
  select case p_kind when 'message' then 'chats' when 'call' then 'chats' when 'enquiry' then 'chats' when 'mention' then 'chats' when 'everyone' then 'chats'
    when 'tour' then 'events' when 'event_soon' then 'events' when 'share' then 'posts' when 'post' then 'posts' else p_kind end;
$$;

-- ---------- what may be attached
create or replace function public.attach_feed_media(p_id uuid, p_media jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_at text := '^' || me::text || '/' || p_id::text || '/';
  v_shown constant text := '(-[0-9]{1,2})?\.(jpg|png|webp|mp4|mov|webm)$';
  v_orig constant text := '-hd(-[0-9]{1,2})?\.(jpg|heic|mp4|mov|webm)$';
  m jsonb;
  n integer;
  videos integer := 0;
begin
  if jsonb_typeof(p_media) <> 'array' or jsonb_array_length(p_media) not between 1 and 10 then raise exception 'Add 1 to 10 files'; end if;
  for m, n in select x, i - 1 from jsonb_array_elements(p_media) with ordinality t(x, i) loop
    if coalesce((m ->> 'kind') not in ('photo', 'video'), true)
       or coalesce((m ->> 'path') !~ (v_at || '[0-9]' || v_shown), true)
       or (m ? 'hd' and coalesce((m ->> 'hd') !~ (v_at || '[0-9]' || v_orig), true))
       or (m ? 'low' and coalesce((m ->> 'low') !~ (v_at || '[0-9]-s\.jpg$'), true))
       or (m ? 'parts' and not public.parts_ok(m -> 'parts', m ->> 'path', v_at || '[0-9]' || v_shown))
       or (m ? 'hdParts' and not public.parts_ok(m -> 'hdParts', m ->> 'hd', v_at || '[0-9]' || v_orig)) then
      raise exception 'Those files do not belong to this post';
    end if;
    if (m ? 'w' or m ? 'h') and not (coalesce(m ->> 'w', '') ~ '^[1-9][0-9]{0,4}$' and coalesce(m ->> 'h', '') ~ '^[1-9][0-9]{0,4}$') then
      raise exception 'That size cannot be right';
    end if;
    if (m ->> 'kind') = 'video' then videos := videos + 1; end if;
  end loop;
  if videos > 3 then raise exception 'Up to 3 videos per post'; end if;
  update public.feed_posts
  set media = (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', x -> 'kind', 'path', x -> 'path', 'parts', public.clean_parts(x -> 'parts'),
                 'hd', x -> 'hd', 'hdParts', public.clean_parts(x -> 'hdParts'), 'low', x -> 'low', 'w', (x ->> 'w')::integer, 'h', (x ->> 'h')::integer)) order by n2)
               from jsonb_array_elements(p_media) with ordinality t(x, n2)) -- nothing else is kept: the AI check would not read it
  where id = p_id and author_id = me and status = 'pending' and media = '[]'::jsonb;
  if not found then raise exception 'Post not found'; end if;
end $$;
/** 2 to 60 parts, each a file of this post with a length; the first is the file the item is known by. */
create function public.parts_ok(p_parts jsonb, p_first text, p_pattern text) returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p_parts) <> 'array' then false else
    jsonb_array_length(p_parts) between 2 and 60 and coalesce(p_parts -> 0 ->> 'p' = p_first, false)
    and (select bool_and(coalesce(x ->> 'p' ~ p_pattern and jsonb_typeof(x -> 's') = 'number' and (x ->> 's')::numeric between 0 and 36000, false)) and count(distinct x ->> 'p') = count(*)
         from jsonb_array_elements(p_parts) x) end;
$$;
create function public.clean_parts(p_parts jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('p', x -> 'p', 's', x -> 's') order by n) from jsonb_array_elements(p_parts) with ordinality t(x, n);
$$;
revoke all on function public.parts_ok(jsonb, text, text), public.clean_parts(jsonb) from public, anon, authenticated;

drop policy "Read files of posts I may see" on storage.objects;
create policy "Read files of posts I may see" on storage.objects for select to authenticated
  using (
    bucket_id = 'feed-media'
    and ((storage.foldername(name))[1] = (select auth.uid())::text
         or exists (select 1 from public.feed_posts p
                    where p.id::text = (storage.foldername(objects.name))[2]
                      and (p.media @> jsonb_build_array(jsonb_build_object('path', objects.name))
                           or p.media @> jsonb_build_array(jsonb_build_object('low', objects.name))
                           or p.media @> jsonb_build_array(jsonb_build_object('hd', objects.name))
                           or p.media @> jsonb_build_array(jsonb_build_object('parts', jsonb_build_array(jsonb_build_object('p', objects.name))))
                           or p.media @> jsonb_build_array(jsonb_build_object('hdParts', jsonb_build_array(jsonb_build_object('p', objects.name)))))
                      and public.can_see_post(p.id)))
  );

-- ---------- the free wall: 1 GB for all files, the last 100 MB stay free
create function public.storage_used() returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint from storage.objects o;
$$;
create function public.storage_room() returns bigint language sql stable security definer set search_path = '' as $$
  select greatest(0, 924 * 1024 * 1024::bigint - public.storage_used());
$$;
revoke all on function public.storage_used(), public.storage_room() from public, anon;
grant execute on function public.storage_room() to authenticated;
revoke execute on function public.storage_used() from authenticated;

create policy "There is room" on storage.objects as restrictive for insert to authenticated with check (public.storage_room() > 0);
drop policy "Add files to my pending feed post" on storage.objects;
create policy "Add files to my pending feed post" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feed-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.unscanned_post((storage.foldername(name))[2])
    and public.feed_file_count((storage.foldername(name))[2]) < 150
  );
-- copies of the app that are still open ask this before they send an original
create or replace function public.original_fits(p_name text) returns boolean language sql stable security definer set search_path = '' as $$ select public.storage_room() > 0 $$;

create or replace function public.stale_files() returns table (bucket text, path text)
language sql security definer set search_path = '' as $$
  select f.bucket, f.path from public.stale_other_files() f
  union all
  (select 'feed-media', o.name::text
   from storage.objects o left join public.feed_posts p on p.id::text = split_part(o.name, '/', 2)
   where o.bucket_id = 'feed-media' and o.created_at < now() - interval '1 day'
     and (p.id is null or p.status = 'deleted' or (p.is_story and p.expires_at < now() - interval '1 day'))
   order by o.created_at
   limit 500);
$$;

-- admins hear of it at 70, 85 and 95 percent; once each, and again only after it went down
create table public.storage_told (level integer primary key, at timestamptz not null default now());
alter table public.storage_told enable row level security;
revoke all on public.storage_told from anon, authenticated;
create function public.storage_watch() returns void language plpgsql security definer set search_path = '' as $$
declare v_share integer := round(public.storage_used() * 100.0 / (1024 * 1024 * 1024)); v_level integer;
begin
  delete from public.storage_told where level > v_share + 5;
  select max(l) into v_level from unnest(array[70, 85, 95]) l where l <= v_share and not exists (select 1 from public.storage_told s where s.level >= l);
  if v_level is null then return; end if;
  insert into public.storage_told (level) select l from unnest(array[70, 85, 95]) l where l <= v_level on conflict do nothing;
  insert into public.notifications (user_id, kind, title, body, link, actor_id)
  select u.id, 'admin', 'Storage is getting full', v_share || ' % of the free room for files is used.', '/admin?tab=storage', null
  from auth.users u join public.app_admins a on a.email = lower(u.email);
end $$;
revoke all on function public.storage_watch() from public, anon, authenticated;

create function public.admin_storage() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'used', public.storage_used(), 'wall', 1024 * 1024 * 1024::bigint,
    'buckets', (select coalesce(jsonb_agg(jsonb_build_object('id', b.bucket_id, 'bytes', b.bytes, 'files', b.files) order by b.bytes desc), '[]')
                from (select bucket_id, sum((metadata ->> 'size')::bigint) as bytes, count(*) as files from storage.objects group by 1) b),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'author', a.full_name, 'body', left(p.body, 80), 'story', p.is_story, 'created_at', p.created_at, 'bytes', s.bytes) order by s.bytes desc), '[]')
              from (select split_part(o.name, '/', 2) as post, sum((o.metadata ->> 'size')::bigint) as bytes from storage.objects o where o.bucket_id = 'feed-media' group by 1 order by 2 desc nulls last limit 40) s
              join public.feed_posts p on p.id::text = s.post and p.status <> 'deleted' join public.profiles a on a.id = p.author_id));
end $$;
revoke all on function public.admin_storage() from public, anon;
grant execute on function public.admin_storage() to authenticated;

-- ---------- the AI check through the queue
alter table public.feed_posts add column held jsonb; -- the files with their originals, while those are not read yet
create table public.scan_files (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  path text not null,
  stage text not null check (stage in ('copy', 'original')),
  ok boolean not null default false,
  primary key (post_id, path)
);
alter table public.scan_files enable row level security;
revoke all on public.scan_files from anon, authenticated;

create function public.media_files(p_item jsonb, p_original boolean) returns setof text language sql immutable set search_path = '' as $$
  select x ->> 'p' from jsonb_array_elements(p_item -> case when p_original then 'hdParts' else 'parts' end) x
  union
  select f from (select p_item ->> case when p_original then 'hd' else 'path' end as f) y where f is not null;
$$;

/** Everything the checker has to read, or null when there is nothing to decide. */
create function public.scan_subject(p_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('author', p.author_id, 'status', p.status, 'body', p.body, 'media', p.media, 'extras', p.extras,
    'game', coalesce((select c.kind = 'game' from public.circles c where c.id = p.circle_id), false),
    'names', (select coalesce(jsonb_agg(a.full_name), '[]') from public.post_mentions m join public.profiles a on a.id = m.user_id where m.post_id = p.id),
    'queued', exists (select 1 from public.scan_files f where f.post_id = p.id and f.stage = 'copy' and not f.ok)
              or exists (select 1 from public.jobs j where j.kind = 'scan' and j.dead_at is null and j.payload ->> 'post' = p.id::text and j.payload ->> 'stage' = 'first'),
    'sizes', (select coalesce(jsonb_object_agg(o.name, (o.metadata ->> 'size')::bigint), '{}') from storage.objects o
              where o.bucket_id = 'feed-media' and o.name like p.author_id || '/' || p.id || '/%'))
  from public.feed_posts p where p.id = p_id and p.status <> 'deleted';
$$;

/** Files that are read one group after the other: about 60 MB (and one file more) or 10 files in one job. */
create function public.queue_scan(p_id uuid, p_stage text, p_paths text[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_stage = 'first' then -- the AI was away: the same first look again, a little later
    insert into public.jobs (kind, payload, run_after)
    select 'scan', jsonb_build_object('post', p_id, 'stage', 'first'), now() + interval '1 minute'
    where not exists (select 1 from public.jobs where kind = 'scan' and dead_at is null and payload ->> 'post' = p_id::text);
    return;
  end if;
  insert into public.scan_files (post_id, path, stage) select p_id, x, p_stage from unnest(p_paths) x on conflict do nothing;
  insert into public.jobs (kind, payload)
  select 'scan', jsonb_build_object('post', p_id, 'stage', p_stage, 'paths', jsonb_agg(g.path order by g.path))
  from (select f.path, floor((sum(coalesce((o.metadata ->> 'size')::bigint, 0)) over (order by f.path) - coalesce((o.metadata ->> 'size')::bigint, 0)) / (60 * 1024 * 1024)) as a,
               (row_number() over (order by f.path) - 1) / 10 as b
        from public.scan_files f left join storage.objects o on o.bucket_id = 'feed-media' and o.name = f.path
        where f.post_id = p_id and f.stage = p_stage and not f.ok) g
  group by g.a, g.b;
end $$;

/** The shown files are fine: the post goes up. Its originals stay aside until they are read as well. */
create function public.publish_checked(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_media jsonb; v_paths text[];
begin
  select media into v_media from public.feed_posts where id = p_id and status = 'pending' for update;
  if not found then return; end if;
  select array_agg(f) into v_paths from jsonb_array_elements(v_media) x, public.media_files(x, true) f;
  perform set_config('haatmilao.checker', 'on', true);
  update public.feed_posts set status = 'published', reject_reason = '', published_at = now(),
    held = case when v_paths is not null then v_media end,
    media = case when v_paths is null then media else (select jsonb_agg(x - 'hd' - 'hdParts' order by n) from jsonb_array_elements(v_media) with ordinality t(x, n)) end
  where id = p_id;
  perform set_config('haatmilao.checker', '', true);
  if v_paths is not null then perform public.queue_scan(p_id, 'original', v_paths); end if;
end $$;

/** The answer about one group of files. */
create function public.scan_answer(p_id uuid, p_stage text, p_paths text[], p_ok boolean, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v public.feed_posts;
begin
  select * into v from public.feed_posts where id = p_id for update; -- two answers at once wait for each other
  if not found or v.status <> (case p_stage when 'original' then 'published' else 'pending' end) then return; end if;
  if not p_ok then
    update public.feed_posts set status = 'rejected', reject_reason = left(p_reason, 200) where id = p_id;
    delete from public.scan_files where post_id = p_id;
    delete from public.jobs where kind = 'scan' and payload ->> 'post' = p_id::text and leased_until is null;
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    values (v.author_id, 'post', case when v.is_story then 'Your story is not allowed' else 'Your post is not allowed' end, left(p_reason, 200), '/feed/' || p_id, null);
    return;
  end if;
  update public.scan_files set ok = true where post_id = p_id and path = any (p_paths);
  if exists (select 1 from public.scan_files where post_id = p_id and stage = p_stage and not ok) then return; end if;
  if p_stage = 'original' then
    perform set_config('haatmilao.checker', 'on', true);
    update public.feed_posts set media = coalesce(held, media), held = null where id = p_id;
    perform set_config('haatmilao.checker', '', true);
  else
    perform public.publish_checked(p_id);
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    values (v.author_id, 'post', case when v.is_story then 'Your story is up' else 'Your post is up' end, 'Haatmilao AI checked it.', '/feed/' || p_id, null);
  end if;
end $$;
revoke all on function public.media_files(jsonb, boolean), public.scan_subject(uuid), public.queue_scan(uuid, text, text[]), public.publish_checked(uuid),
  public.scan_answer(uuid, text, text[], boolean, text) from public, anon, authenticated;
grant execute on function public.scan_subject(uuid), public.queue_scan(uuid, text, text[]), public.publish_checked(uuid),
  public.scan_answer(uuid, text, text[], boolean, text) to service_role;

-- ---------- is a file what its name says? Photos of rooms, CVs and profile photos are looked at within about a minute
-- (feed files during the AI check; chat files are locked, nobody but the chat can open them).
create table public.file_check_mark (one boolean primary key default true check (one), at timestamptz not null default now());
alter table public.file_check_mark enable row level security;
revoke all on public.file_check_mark from anon, authenticated;
insert into public.file_check_mark default values;
create function public.queue_file_checks() returns void language plpgsql security definer set search_path = '' as $$
declare v_files jsonb; v_last timestamptz;
begin
  select jsonb_agg(jsonb_build_object('b', o.bucket_id, 'n', o.name)), max(o.updated_at) into v_files, v_last
  from (select x.bucket_id, x.name, x.updated_at from storage.objects x, public.file_check_mark m
        where x.bucket_id in ('listing-photos', 'cvs', 'avatars') and x.updated_at > m.at and x.updated_at <= now()
        order by x.updated_at limit 50) o;
  if v_files is null then return; end if;
  update public.file_check_mark set at = v_last;
  insert into public.jobs (kind, payload) values ('file', jsonb_build_object('files', v_files));
end $$;
revoke all on function public.queue_file_checks() from public, anon, authenticated;
