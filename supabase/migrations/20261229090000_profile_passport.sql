-- Profile "passport": cover photo, work or study, town and links. Nobody can write these (or bio) directly:
-- the feed-scan Edge Function checks the words and the cover first, then saves them with the service role.
-- An unchecked cover is never stored, so nothing unscanned is ever public.

create function public.valid_links(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 6 and not exists (
    select 1 from jsonb_array_elements(p) l
    where coalesce(char_length(l ->> 'label') not between 1 and 30, true)
       or coalesce(l ->> 'url' !~ '^https://[^[:space:]<>"]{3,200}$', true));
$$;

alter table public.profiles
  add column cover text check (cover is null or cover ~ ('^' || id::text || '/[a-z0-9]{8,16}\.jpg$')),
  add column work text not null default '' check (char_length(work) <= 80),
  add column town text not null default '' check (char_length(town) <= 60),
  add column links jsonb not null default '[]' check (public.valid_links(links));
-- no select or update grant on the new columns: reading goes through profile_view (private accounts)
revoke update (bio) on public.profiles from authenticated;

create table public.profile_scans (
  user_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now()
);
create index profile_scans_user on public.profile_scans (user_id, at);
alter table public.profile_scans enable row level security; -- service role only

create function public.start_profile_scan(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_banned(p_user) then raise exception 'Your account is deactivated'; end if;
  delete from public.profile_scans where user_id = p_user and at < now() - interval '1 hour';
  if (select count(*) from public.profile_scans where user_id = p_user) >= 10 then
    raise exception 'Too many changes this hour. Try again later.';
  end if;
  insert into public.profile_scans (user_id) values (p_user);
end;
$$;

-- p_cover: null = keep, '' = remove, else the new path. Returns the old cover path to delete.
create function public.save_profile_public(p_user uuid, p_bio text, p_work text, p_town text, p_links jsonb, p_cover text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_old text;
begin
  select cover into v_old from public.profiles where id = p_user;
  update public.profiles
  set bio = trim(coalesce(p_bio, '')), work = trim(coalesce(p_work, '')), town = trim(coalesce(p_town, '')),
      links = coalesce(p_links, '[]'), cover = case when p_cover is null then cover else nullif(p_cover, '') end
  where id = p_user;
  return case when p_cover is null then null else v_old end;
end;
$$;

drop function public.profile_view(uuid);
create function public.profile_view(p_user uuid) returns table (id uuid, full_name text, avatar text, bio text, is_private boolean, verified boolean,
  relation text, same_community boolean, can_view boolean, followers integer, handshakes integer, posts integer,
  cover text, work text, town text, links jsonb, joined timestamptz, helps integer)
language plpgsql stable security definer set search_path = '' as $$
declare r text; v_can boolean;
begin
  if auth.uid() is null or public.is_banned(auth.uid()) or public.is_blocked_pair(auth.uid(), p_user) then return; end if;
  r := public.relation_to(p_user);
  select (r in ('self', 'handshake', 'following') or not pr.is_private) into v_can from public.profiles pr where pr.id = p_user;
  return query
    select p.id, p.full_name, p.avatar, case when v_can then p.bio else '' end, p.is_private, p.verified, r, public.shares_community(p.id), v_can,
           (select count(*)::integer from public.follows f where f.followee_id = p.id and f.status = 'accepted'),
           (select count(*)::integer from public.handshake_links h where p.id in (h.a_id, h.b_id) and h.status = 'accepted'),
           case when v_can then (select count(*)::integer from public.feed_posts x where x.author_id = p.id and not x.is_story and x.status = 'published' and public.can_see_post(x.id)) else 0 end,
           p.cover, case when v_can then p.work else '' end, case when v_can then p.town else '' end,
           case when v_can then p.links else '[]'::jsonb end, p.created_at, p.helps_given
    from public.profiles p where p.id = p_user and not public.is_banned(p.id);
end;
$$;

-- someone else's Proof of Help: what kind, how long and when. Never the request's words or who asked.
create function public.proof_of_help(p_user uuid) returns table (category text, minutes integer, done_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.category::text, p.minutes::integer, p.done_at from public.posts p
  where p.helper_id = p_user and p.status = 'done'
    and exists (select 1 from public.profile_view(p_user) v where v.can_view)
  order by p.done_at desc limit 10;
$$;

revoke execute on function public.valid_links, public.start_profile_scan, public.save_profile_public, public.profile_view, public.proof_of_help from public, anon, authenticated;
grant execute on function public.profile_view, public.proof_of_help to authenticated;
grant execute on function public.start_profile_scan, public.save_profile_public to service_role;
-- the check constraint on profiles.links runs as whoever updates their profile, so they must be able to call it
grant execute on function public.valid_links to authenticated, service_role;
