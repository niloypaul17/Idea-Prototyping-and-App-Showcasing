-- Games hub, part 2.
--   * more well-known sites, and up to 4 links for each game
--   * a live game stays online while an edit waits for review: the edit is a draft (hub_drafts) that only its
--     maker and the admins can read; approving copies it into the game
--   * page look (layout, letters, buttons, screenshots, colours) is only fixed choices, so it changes at once
--   * extras: wide banner, features, controls, credits, trailer. Plain text, checked here, reviewed like the rest.
--     Null means "keep what it was", so a phone or an older app never wipes them
--   * a file that belongs to a game can't be swapped for another one after the review

create or replace function public.hub_link_ok(p_url text) returns boolean
language sql immutable set search_path = '' as $$
  select p_url ~* '^https://([a-z0-9-]+\.)*(itch\.io|github\.com|gitlab\.com|drive\.google\.com|play\.google\.com|apps\.apple\.com|testflight\.apple\.com|dropbox\.com|mediafire\.com|gamejolt\.com|store\.steampowered\.com|store\.epicgames\.com|gog\.com|apps\.microsoft\.com|newgrounds\.com)(/|$)'
$$;

alter table public.hub_games
  add column links text[] not null default '{}',
  add column extra jsonb not null default '{}'::jsonb,
  add column look jsonb not null default '{}'::jsonb,
  add column whats_new text not null default '' check (char_length(whats_new) <= 500);
update public.hub_games set links = array[external_url] where external_url is not null;

create table public.hub_drafts (
  game_id uuid primary key references public.hub_games (id) on delete cascade,
  data jsonb not null,
  status text not null default 'pending' check (status in ('pending','rejected')),
  reject_reason text not null default '',
  scan_status text not null default 'none' check (scan_status in ('none','clean','flagged','error')),
  scan_note text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.hub_drafts enable row level security;
create policy "My own drafts, or all as admin" on public.hub_drafts
  for select to authenticated
  using (public.is_app_admin() or exists (select 1 from public.hub_games g where g.id = game_id and g.owner_id = (select auth.uid())));
grant select on public.hub_drafts to authenticated;

-- the parts of a game that need a review, as one object
create function public.hub_fields(g public.hub_games) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('title', g.title, 'tagline', g.tagline, 'description', g.description, 'genre', g.genre,
    'platforms', g.platforms, 'tags', g.tags, 'version', g.version, 'cover_path', g.cover_path, 'shots', g.shots,
    'web_file', g.web_file, 'dl_file', g.dl_file, 'dl_name', g.dl_name, 'dl_size', g.dl_size, 'links', g.links,
    'extra', g.extra, 'whats_new', g.whats_new)
$$;

-- only the keys we know, each one checked
create function public.hub_extra(p jsonb, p_me uuid) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare f text; v_features jsonb := coalesce(p -> 'features', '[]'::jsonb);
begin
  if jsonb_typeof(v_features) <> 'array' or jsonb_array_length(v_features) > 8 then raise exception 'At most 8 features'; end if;
  for f in select jsonb_array_elements_text(v_features) loop
    if char_length(f) > 100 or not public.hub_text_ok(f) then raise exception 'A feature is one short line'; end if;
  end loop;
  if char_length(coalesce(p ->> 'controls', '')) > 600 or char_length(coalesce(p ->> 'credits', '')) > 600 then
    raise exception 'Controls and credits can be up to 600 letters each'; end if;
  if not (public.hub_text_ok(p ->> 'controls') and public.hub_text_ok(p ->> 'credits')) then
    raise exception 'Links in the text can only go to the sites on the list'; end if;
  if coalesce(p ->> 'trailer', '') <> '' and (p ->> 'trailer') !~
     '^https://((www\.|m\.)?youtube\.com/(watch\?v=|shorts/)[A-Za-z0-9_-]{6,20}|youtu\.be/[A-Za-z0-9_-]{6,20}|vimeo\.com/[0-9]{6,12})([?&][A-Za-z0-9_=&.-]{0,80})?$' then
    raise exception 'The trailer must be a YouTube or Vimeo link'; end if;
  if coalesce(p ->> 'banner', '') <> '' and (p ->> 'banner') !~ ('^' || p_me::text || '/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$') then
    raise exception 'File path not recognised'; end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'features', case when jsonb_array_length(v_features) > 0 then v_features end,
    'controls', nullif(trim(p ->> 'controls'), ''), 'credits', nullif(trim(p ->> 'credits'), ''),
    'trailer', nullif(p ->> 'trailer', ''), 'banner', nullif(p ->> 'banner', '')));
end;
$$;

drop function public.submit_game(uuid, text, text, text, text, text[], text[], text, jsonb, text, text[], text, text, text, integer, text);
create function public.submit_game(
  p_id uuid, p_title text, p_tagline text, p_description text, p_genre text, p_platforms text[],
  p_tags text[], p_version text, p_theme jsonb, p_cover text, p_shots text[],
  p_web_file text, p_dl_file text, p_dl_name text, p_dl_size integer, p_external_url text,
  p_links text[] default null, p_extra jsonb default null, p_whats_new text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid(); v_id uuid; v_old public.hub_games; v_draft public.hub_drafts; v_base jsonb := '{}'; v_new jsonb;
  pf text; t text; v_theme jsonb; v_links text[]; v_extra jsonb; v_whats text; v_scan text := 'none'; v_note text := '';
  v_ext text := nullif(trim(coalesce(p_external_url, '')), '');
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  if (select count(*) from public.hub_games where owner_id = me and updated_at > now() - interval '1 day') >= 3
     and p_id is null then raise exception 'You can upload 3 games a day'; end if;
  if p_id is null and (select count(*) from public.hub_games where owner_id = me and status <> 'removed') >= 5 then
    raise exception 'You can have 5 games at a time'; end if;
  if p_id is not null then
    select * into v_old from public.hub_games where id = p_id and owner_id = me for update;
    if v_old.id is null then raise exception 'Not your game'; end if;
    select * into v_draft from public.hub_drafts where game_id = p_id;
    v_base := coalesce(v_draft.data, public.hub_fields(v_old));
  end if;

  if char_length(trim(coalesce(p_title, ''))) not between 3 and 80 then raise exception 'The title needs 3 to 80 letters'; end if;
  if char_length(p_tagline) > 120 or char_length(p_description) > 4000 or char_length(p_whats_new) > 500 then raise exception 'That text is too long'; end if;
  if not (public.hub_text_ok(p_title) and public.hub_text_ok(p_tagline) and public.hub_text_ok(p_description) and public.hub_text_ok(p_whats_new)) then
    raise exception 'Links in the text can only go to the sites on the list'; end if;
  if coalesce(p_genre, 'other') not in ('action','puzzle','adventure','platformer','racing','strategy','sports','story','educational','other') then
    raise exception 'Pick a type from the list'; end if;
  if coalesce(array_length(p_platforms, 1), 0) = 0 or not (p_platforms <@ array['web','windows','macos','linux','android','ios']) then
    raise exception 'Pick the platforms your game runs on'; end if;
  if coalesce(array_length(p_tags, 1), 0) > 5 then raise exception 'At most 5 tags'; end if;
  if coalesce(array_length(p_shots, 1), 0) > 6 then raise exception 'At most 6 screenshots'; end if;
  foreach t in array coalesce(p_tags, '{}') loop
    if char_length(t) > 20 or not public.hub_text_ok(t) then raise exception 'Tags are short plain words'; end if;
  end loop;
  -- every file must live in my own folder
  foreach pf in array array_remove(array[p_cover, p_web_file, p_dl_file], null) || coalesce(p_shots, '{}') loop
    if pf !~ ('^' || me::text || '/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$') then raise exception 'File path not recognised'; end if;
  end loop;
  if 'web' = any (p_platforms) and p_web_file is null then raise exception 'A browser game needs its one html file'; end if;
  if p_web_file is not null and p_web_file !~* '\.html?$' then raise exception 'The browser file must be .html'; end if;
  if p_dl_file is not null and p_dl_file !~* '\.(zip|apk)$' then raise exception 'Downloads must be .zip or .apk (put other files inside a zip)'; end if;
  if p_dl_file is not null and coalesce(p_dl_size, 0) not between 1 and 47185920 then raise exception 'Downloads can be up to 45 MB'; end if;

  -- an older app sends only one link: it replaces the first one and the others stay
  v_links := coalesce(p_links, array_remove(array[v_ext], null)
    || case when v_ext is null then '{}'::text[] else coalesce((select array_agg(x) from (select jsonb_array_elements_text(v_base -> 'links') x offset 1) q where x <> v_ext), '{}') end);
  if coalesce(array_length(v_links, 1), 0) > 4 then raise exception 'At most 4 links'; end if;
  foreach t in array v_links loop
    if char_length(t) > 300 or not public.hub_link_ok(t) then raise exception 'Each link must go to a site on the list (itch.io, Steam, GitHub, an app store...)'; end if;
  end loop;
  if exists (select 1 from unnest(p_platforms) x where x <> 'web') and p_dl_file is null and cardinality(v_links) = 0 then
    raise exception 'Add a download file or a download link for the other platforms'; end if;
  v_theme := jsonb_build_object('bg', coalesce(p_theme ->> 'bg', '#fafaf7'), 'accent', coalesce(p_theme ->> 'accent', '#0f6b4f'));
  if (v_theme ->> 'bg') !~ '^#[0-9a-fA-F]{6}$' or (v_theme ->> 'accent') !~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'Colours must look like #aabbcc'; end if;
  v_extra := case when p_extra is null then coalesce(v_base -> 'extra', '{}') else public.hub_extra(p_extra, me) end;
  v_whats := trim(coalesce(p_whats_new, v_base ->> 'whats_new', ''));

  v_new := jsonb_build_object('title', trim(p_title), 'tagline', trim(coalesce(p_tagline, '')), 'description', trim(coalesce(p_description, '')),
    'genre', coalesce(p_genre, 'other'), 'platforms', p_platforms, 'tags', coalesce(p_tags, '{}'), 'version', left(coalesce(p_version, '1.0'), 20),
    'cover_path', p_cover, 'shots', coalesce(p_shots, '{}'), 'web_file', p_web_file, 'dl_file', p_dl_file, 'dl_name', left(p_dl_name, 100),
    'dl_size', p_dl_size, 'links', v_links, 'extra', v_extra, 'whats_new', v_whats);

  if p_id is null then
    insert into public.hub_games (owner_id, title) values (me, trim(p_title)) returning id into v_id;
    perform public.hub_apply(v_id, v_new);
    update public.hub_games set theme = v_theme where id = v_id;
    return v_id;
  end if;

  -- a scan belongs to one file: keep its result only while the file is the same
  if p_dl_file is not null and p_dl_file = v_old.dl_file then v_scan := v_old.scan_status; v_note := v_old.scan_note;
  elsif p_dl_file is not null and p_dl_file = v_draft.data ->> 'dl_file' then v_scan := v_draft.scan_status; v_note := v_draft.scan_note; end if;

  if v_old.status = 'approved' then
    update public.hub_games set theme = v_theme where id = p_id;
    if v_new = public.hub_fields(v_old) then
      delete from public.hub_drafts where game_id = p_id; -- back to how it is now: nothing to review
    else
      insert into public.hub_drafts (game_id, data, scan_status, scan_note) values (p_id, v_new, v_scan, v_note)
      on conflict (game_id) do update set data = excluded.data, status = 'pending', reject_reason = '',
        scan_status = excluded.scan_status, scan_note = excluded.scan_note, updated_at = now();
    end if;
  else
    delete from public.hub_drafts where game_id = p_id;
    perform public.hub_apply(p_id, v_new);
    update public.hub_games set theme = v_theme, status = 'pending', reject_reason = '', approved_at = null,
      scan_status = v_scan, scan_note = v_note where id = p_id;
  end if;
  return p_id;
end;
$$;

-- put the reviewed parts into the game (only called by the functions here)
create function public.hub_apply(p_id uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.hub_games;
begin
  select * into r from public.hub_games where id = p_id for update;
  r := jsonb_populate_record(r, p_data);
  update public.hub_games set title = r.title, tagline = r.tagline, description = r.description, genre = r.genre, platforms = r.platforms,
    tags = r.tags, version = r.version, cover_path = r.cover_path, shots = r.shots, web_file = r.web_file, dl_file = r.dl_file,
    dl_name = r.dl_name, dl_size = r.dl_size, links = r.links, external_url = r.links[1], extra = r.extra, whats_new = r.whats_new,
    updated_at = now()
  where id = p_id;
end;
$$;

-- colours and fixed choices only: live at once, no review needed
create function public.set_game_look(p_id uuid, p_theme jsonb, p_look jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_banned(auth.uid()) then raise exception 'Your account is deactivated'; end if;
  if coalesce(p_theme ->> 'bg', '') !~ '^#[0-9a-fA-F]{6}$' or coalesce(p_theme ->> 'accent', '') !~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'Colours must look like #aabbcc'; end if;
  if coalesce(p_look ->> 'layout', 'classic') not in ('classic','side','poster') or coalesce(p_look ->> 'font', 'clean') not in ('clean','code','soft')
     or coalesce(p_look ->> 'button', 'solid') not in ('solid','outline','soft') or coalesce(p_look ->> 'shots', 'grid') not in ('grid','row','big') then
    raise exception 'Pick one of the looks on the page'; end if;
  update public.hub_games set theme = jsonb_build_object('bg', p_theme ->> 'bg', 'accent', p_theme ->> 'accent'),
    look = jsonb_build_object('layout', coalesce(p_look ->> 'layout', 'classic'), 'font', coalesce(p_look ->> 'font', 'clean'),
      'button', coalesce(p_look ->> 'button', 'solid'), 'shots', coalesce(p_look ->> 'shots', 'grid'))
  where id = p_id and owner_id = auth.uid();
  if not found then raise exception 'Not your game'; end if;
end;
$$;

create function public.discard_game_draft(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.hub_drafts d using public.hub_games g where d.game_id = p_id and g.id = p_id and g.owner_id = auth.uid();
$$;

-- p_seen: the version the admin looked at. If the maker changed it meanwhile, the admin looks again
drop function public.admin_review_game(uuid, text, text);
create function public.admin_review_game(p_id uuid, p_decision text, p_reason text default '', p_seen timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.hub_games; d public.hub_drafts;
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  if p_decision not in ('approve', 'reject') then raise exception 'approve or reject'; end if;
  select * into g from public.hub_games where id = p_id for update;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.status = 'approved' then
    select * into d from public.hub_drafts where game_id = p_id and status = 'pending' for update;
  end if;
  if p_seen is not null and p_seen <> coalesce(d.updated_at, g.updated_at) then
    raise exception 'This game was changed just now. Look at it again.'; end if;
  if d.game_id is not null then
    if p_decision = 'approve' then
      perform public.hub_apply(p_id, d.data);
      update public.hub_games set scan_status = d.scan_status, scan_note = d.scan_note where id = p_id;
      delete from public.hub_drafts where game_id = p_id;
    else
      update public.hub_drafts set status = 'rejected', reject_reason = left(coalesce(p_reason, ''), 200) where game_id = p_id;
    end if;
  elsif p_decision = 'approve' then
    update public.hub_games set status = 'approved', approved_at = now(), reject_reason = '' where id = p_id;
    delete from public.hub_reports where game_id = p_id;
  else
    update public.hub_games set status = 'rejected', reject_reason = left(coalesce(p_reason, ''), 200), approved_at = null where id = p_id;
  end if;
end;
$$;

drop function public.admin_games_queue();
create function public.admin_games_queue() returns table (
  id uuid, title text, owner_name text, platforms text[], scan_status text, scan_note text, updated_at timestamptz,
  has_web boolean, has_download boolean, external_url text, reports bigint, reject_reason text, links text[], is_update boolean
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  return query
    select q.id, (q.f ->> 'title'), p.full_name, array(select jsonb_array_elements_text(q.f -> 'platforms')), q.scan, q.note, q.at,
           q.f ->> 'web_file' is not null, q.f ->> 'dl_file' is not null, q.f -> 'links' ->> 0,
           (select count(*) from public.hub_reports r where r.game_id = q.id), q.reason,
           array(select jsonb_array_elements_text(q.f -> 'links')), q.upd
    from (
      select g.id, g.owner_id, public.hub_fields(g) f, g.scan_status scan, g.scan_note note, g.updated_at at, g.reject_reason reason, false upd
      from public.hub_games g where g.status = 'pending'
      union all
      select g.id, g.owner_id, d.data, d.scan_status, d.scan_note, d.updated_at, '', true
      from public.hub_drafts d join public.hub_games g on g.id = d.game_id where d.status = 'pending' and g.status = 'approved'
    ) q join public.profiles p on p.id = q.owner_id order by q.at;
end;
$$;

-- the scanner says which file it looked at, so its result never lands on another one
drop function public.set_game_scan(uuid, text, text);
create function public.set_game_scan(p_id uuid, p_status text, p_note text, p_file text default null) returns void
language sql security definer set search_path = '' as $$
  update public.hub_games set scan_status = p_status, scan_note = left(p_note, 200) where id = p_id and (p_file is null or dl_file = p_file);
  update public.hub_drafts set scan_status = p_status, scan_note = left(p_note, 200) where game_id = p_id and data ->> 'dl_file' = p_file;
$$;

-- ---------- storage: no swapping of a file that a game uses ----------
-- a function, because a storage rule must not read these tables with the visitor's own rights
create function public.game_file_in_use(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.hub_games g
                 where p_name in (g.web_file, g.dl_file, g.cover_path, g.extra ->> 'banner') or p_name = any (g.shots))
      or exists (select 1 from public.hub_drafts d
                 where p_name in (d.data ->> 'web_file', d.data ->> 'dl_file', d.data ->> 'cover_path', d.data -> 'extra' ->> 'banner') or d.data -> 'shots' ? p_name)
$$;
drop policy "Add my own game pictures" on storage.objects;
create policy "Add my own game pictures" on storage.objects for insert to authenticated
  with check (bucket_id = 'game-media' and (storage.foldername(name))[1] = (select auth.uid())::text and not public.game_file_in_use(name));
drop policy "Add my own game files" on storage.objects;
create policy "Add my own game files" on storage.objects for insert to authenticated
  with check (bucket_id = 'game-files' and (storage.foldername(name))[1] = (select auth.uid())::text and not public.game_file_in_use(name));

revoke execute on function public.submit_game, public.admin_review_game, public.admin_games_queue, public.set_game_scan, public.hub_apply,
  public.hub_fields, public.hub_extra, public.set_game_look, public.discard_game_draft, public.game_file_in_use from public, anon;
revoke execute on function public.hub_apply, public.hub_extra, public.set_game_scan from authenticated;
grant execute on function public.submit_game, public.admin_review_game, public.admin_games_queue, public.set_game_look,
  public.discard_game_draft, public.game_file_in_use to authenticated;
grant execute on function public.set_game_scan to service_role;
