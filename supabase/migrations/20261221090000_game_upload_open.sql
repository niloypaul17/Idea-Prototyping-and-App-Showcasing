-- Anyone signed in can upload a game (it still waits for an admin to approve it). Limits stay: 3 a day, 5 games.
create or replace function public.submit_game(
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

