-- Community games hub (like itch.io): people upload games for the browser, Windows, macOS, Linux, Android
-- or iPhone/iPad (as a store link), each game gets its own page. SAFETY, in layers:
--   * only people with trust level Known or higher can upload; 3 uploads or edits a day, 5 games each
--   * nothing is public until a main admin approves it; any edit sends it back for review
--   * browser games are ONE html file that runs in a sandboxed frame on a page that has no network access
--   * downloads are zip/apk only (45 MB), scanned with VirusTotal when its key is set, flagged if not scanned
--   * links in text and "external download" links must go to a short list of well-known sites
--   * 3 different reports send a game back to review
create table public.hub_games (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  tagline text not null default '' check (char_length(tagline) <= 120),
  description text not null default '' check (char_length(description) <= 4000),
  genre text not null default 'other' check (genre in ('action','puzzle','adventure','platformer','racing','strategy','sports','story','educational','other')),
  platforms text[] not null default '{}',
  tags text[] not null default '{}',
  version text not null default '1.0' check (char_length(version) <= 20),
  theme jsonb not null default '{}'::jsonb,
  cover_path text,
  shots text[] not null default '{}',
  web_file text,
  dl_file text,
  dl_name text check (char_length(dl_name) <= 100),
  dl_size integer check (dl_size between 1 and 47185920),
  external_url text check (char_length(external_url) <= 300),
  scan_status text not null default 'none' check (scan_status in ('none','clean','flagged','error')),
  scan_note text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected','removed')),
  reject_reason text not null default '',
  plays integer not null default 0,
  rating_sum integer not null default 0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz
);
create index hub_games_owner on public.hub_games (owner_id);
create index hub_games_status on public.hub_games (status, approved_at desc);
alter table public.hub_games enable row level security;
create policy "See approved games, my own, or all as admin" on public.hub_games
  for select to authenticated
  using (status = 'approved' or owner_id = (select auth.uid()) or public.is_app_admin());
grant select on public.hub_games to authenticated;

create table public.hub_ratings (
  game_id uuid not null references public.hub_games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  stars integer not null check (stars between 1 and 5),
  primary key (game_id, user_id)
);
create table public.hub_plays (
  game_id uuid not null references public.hub_games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (game_id, user_id)
);
create table public.hub_reports (
  game_id uuid not null references public.hub_games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 200),
  created_at timestamptz not null default now(),
  primary key (game_id, user_id)
);
create index hub_ratings_user on public.hub_ratings (user_id);
create index hub_plays_user on public.hub_plays (user_id);
create index hub_reports_user on public.hub_reports (user_id);
alter table public.hub_ratings enable row level security;
alter table public.hub_plays enable row level security;
alter table public.hub_reports enable row level security;
-- no policies: only the functions below read or write these

-- links must go to well-known sites only
create function public.hub_link_ok(p_url text) returns boolean
language sql immutable set search_path = '' as $$
  select p_url ~* '^https://([a-z0-9-]+\.)*(itch\.io|github\.com|gitlab\.com|drive\.google\.com|play\.google\.com|apps\.apple\.com|testflight\.apple\.com|dropbox\.com|mediafire\.com|gamejolt\.com)(/|$)'
$$;
create function public.hub_text_ok(p_text text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare u text;
begin
  for u in select m[1] from regexp_matches(coalesce(p_text, ''), '(https?://[^\s]+)', 'gi') as m loop
    if not public.hub_link_ok(u) then return false; end if;
  end loop;
  return coalesce(p_text, '') !~* '(www\.[a-z0-9-]+\.[a-z]{2,}|bit\.ly|t\.me/|wa\.me/)';
end;
$$;

create function public.submit_game(
  p_id uuid, p_title text, p_tagline text, p_description text, p_genre text, p_platforms text[],
  p_tags text[], p_version text, p_theme jsonb, p_cover text, p_shots text[],
  p_web_file text, p_dl_file text, p_dl_name text, p_dl_size integer, p_external_url text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid(); v_id uuid; v_old public.hub_games; pf text; t text; v_theme jsonb;
  v_ext text := nullif(trim(coalesce(p_external_url, '')), '');
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  if public.trust_level(me) < 1 then raise exception 'Help someone once (or verify your email) to become Known, then you can upload games'; end if;
  if (select count(*) from public.hub_games where owner_id = me and updated_at > now() - interval '1 day') >= 3
     and p_id is null then raise exception 'You can upload 3 games a day'; end if;
  if p_id is null and (select count(*) from public.hub_games where owner_id = me and status <> 'removed') >= 5 then
    raise exception 'You can have 5 games at a time'; end if;
  if not (public.hub_text_ok(p_title) and public.hub_text_ok(p_tagline) and public.hub_text_ok(p_description)) then
    raise exception 'Links in the text can only go to itch.io, GitHub, Google Drive, the app stores, Dropbox, MediaFire or Game Jolt'; end if;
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
  if v_ext is not null and not public.hub_link_ok(v_ext) then raise exception 'The download link must go to a well-known site (itch.io, GitHub, Google Drive, an app store...)'; end if;
  if exists (select 1 from unnest(p_platforms) x where x <> 'web') and p_dl_file is null and v_ext is null then
    raise exception 'Add a download file or a download link for the other platforms'; end if;
  v_theme := jsonb_build_object('bg', coalesce(p_theme ->> 'bg', '#fafaf7'), 'accent', coalesce(p_theme ->> 'accent', '#0f6b4f'));
  if (v_theme ->> 'bg') !~ '^#[0-9a-fA-F]{6}$' or (v_theme ->> 'accent') !~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'Colours must look like #aabbcc'; end if;

  if p_id is null then
    insert into public.hub_games (owner_id, title, tagline, description, genre, platforms, tags, version, theme, cover_path, shots,
                                  web_file, dl_file, dl_name, dl_size, external_url)
    values (me, trim(p_title), trim(coalesce(p_tagline, '')), trim(coalesce(p_description, '')), coalesce(p_genre, 'other'), p_platforms,
            coalesce(p_tags, '{}'), left(coalesce(p_version, '1.0'), 20), v_theme, p_cover, coalesce(p_shots, '{}'),
            p_web_file, p_dl_file, left(p_dl_name, 100), p_dl_size, v_ext)
    returning id into v_id;
  else
    select * into v_old from public.hub_games where id = p_id and owner_id = me for update;
    if v_old.id is null then raise exception 'Not your game'; end if;
    update public.hub_games set title = trim(p_title), tagline = trim(coalesce(p_tagline, '')),
      description = trim(coalesce(p_description, '')), genre = coalesce(p_genre, 'other'), platforms = p_platforms,
      tags = coalesce(p_tags, '{}'), version = left(coalesce(p_version, '1.0'), 20), theme = v_theme, cover_path = p_cover,
      shots = coalesce(p_shots, '{}'), web_file = p_web_file, dl_file = p_dl_file, dl_name = left(p_dl_name, 100),
      dl_size = p_dl_size, external_url = v_ext, status = 'pending', reject_reason = '', approved_at = null,
      scan_status = case when p_dl_file is distinct from v_old.dl_file then 'none' else v_old.scan_status end,
      scan_note = case when p_dl_file is distinct from v_old.dl_file then '' else v_old.scan_note end,
      updated_at = now()
    where id = p_id;
    v_id := p_id;
  end if;
  return v_id;
end;
$$;

create function public.delete_game(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.hub_games where id = p_id and (owner_id = auth.uid() or public.is_app_admin());
end;
$$;

create function public.rate_game(p_id uuid, p_stars integer) returns void
language plpgsql security definer set search_path = '' as $$
declare old integer;
begin
  if not exists (select 1 from public.hub_games where id = p_id and status = 'approved') then raise exception 'Game not found'; end if;
  if (select owner_id from public.hub_games where id = p_id) = auth.uid() then raise exception 'You can''t rate your own game'; end if;
  select stars into old from public.hub_ratings where game_id = p_id and user_id = auth.uid();
  insert into public.hub_ratings (game_id, user_id, stars) values (p_id, auth.uid(), p_stars)
    on conflict (game_id, user_id) do update set stars = excluded.stars;
  update public.hub_games set rating_sum = rating_sum - coalesce(old, 0) + p_stars,
    rating_count = rating_count + (case when old is null then 1 else 0 end) where id = p_id;
end;
$$;

create function public.count_play(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.hub_games where id = p_id and status = 'approved') then return; end if;
  insert into public.hub_plays (game_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  if found then update public.hub_games set plays = plays + 1 where id = p_id; end if;
end;
$$;

create function public.report_game(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.hub_reports (game_id, user_id, reason) values (p_id, auth.uid(), left(trim(p_reason), 200))
    on conflict do nothing;
  if (select count(*) from public.hub_reports where game_id = p_id) >= 3 then
    update public.hub_games set status = 'pending', approved_at = null,
      reject_reason = 'Reported by several people, under review' where id = p_id and status = 'approved';
  end if;
end;
$$;

create function public.my_game_rating(p_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select stars from public.hub_ratings where game_id = p_id and user_id = auth.uid()
$$;

-- admins
create function public.admin_review_game(p_id uuid, p_decision text, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  if p_decision = 'approve' then
    update public.hub_games set status = 'approved', approved_at = now(), reject_reason = '' where id = p_id;
    delete from public.hub_reports where game_id = p_id;
  elsif p_decision = 'reject' then
    update public.hub_games set status = 'rejected', reject_reason = left(coalesce(p_reason, ''), 200), approved_at = null where id = p_id;
  else raise exception 'approve or reject'; end if;
end;
$$;
create function public.admin_games_queue() returns table (
  id uuid, title text, owner_name text, platforms text[], scan_status text, scan_note text, updated_at timestamptz,
  has_web boolean, has_download boolean, external_url text, reports bigint, reject_reason text
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  return query
    select g.id, g.title, p.full_name, g.platforms, g.scan_status, g.scan_note, g.updated_at, g.web_file is not null,
           g.dl_file is not null, g.external_url, (select count(*) from public.hub_reports r where r.game_id = g.id), g.reject_reason
    from public.hub_games g join public.profiles p on p.id = g.owner_id
    where g.status = 'pending' order by g.updated_at;
end;
$$;
create function public.set_game_scan(p_id uuid, p_status text, p_note text) returns void
language sql security definer set search_path = '' as $$
  update public.hub_games set scan_status = p_status, scan_note = left(p_note, 200) where id = p_id;
$$;

revoke execute on function public.submit_game, public.delete_game, public.rate_game, public.count_play, public.report_game,
  public.my_game_rating, public.admin_review_game, public.admin_games_queue, public.set_game_scan from public, anon;
grant execute on function public.submit_game, public.delete_game, public.rate_game, public.count_play, public.report_game,
  public.my_game_rating, public.admin_review_game, public.admin_games_queue to authenticated;
grant execute on function public.set_game_scan to service_role;

-- ---------- storage ----------
-- pictures: public (they only show on game pages); files: private, handed out only for approved games
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('game-media', 'game-media', true, 2097152, array['image/jpeg','image/png','image/webp']),
  ('game-files', 'game-files', false, 47185920, null)
on conflict (id) do nothing;

create policy "Add my own game pictures" on storage.objects for insert to authenticated
  with check (bucket_id = 'game-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Remove my own game pictures" on storage.objects for delete to authenticated
  using (bucket_id = 'game-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Add my own game files" on storage.objects for insert to authenticated
  with check (bucket_id = 'game-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Remove my own game files" on storage.objects for delete to authenticated
  using (bucket_id = 'game-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Read game files: owner, admin, or an approved game" on storage.objects for select to authenticated
  using (bucket_id = 'game-files' and (
    (storage.foldername(name))[1] = (select auth.uid())::text or public.is_app_admin()
    or exists (select 1 from public.hub_games g where g.status = 'approved' and name in (g.web_file, g.dl_file))
  ));
