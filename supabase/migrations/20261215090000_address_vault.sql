-- Address Vault + minimal Trust Levels (Haatmilao v2, phase 1a).
--
-- Problem: the moment someone accepted a request they could read the requester's exact spot
-- (post_locations), and any circle member could read a relay's exact drop-off (posts.dest_lat/lng).
-- Now:
--   * the exact spot is readable only by the person who posted it, plus people they chose to share
--     it with (spot_grants: one person, expires, can be hidden again). Everyone else sees the
--     blurred area (approx_lat/lng) and the optional public meet point.
--   * relay drop-off coordinates move from posts (everyone) into post_locations (the vault).
--   * relay hop rows keep only blurred coordinates, so a carrier never learns an exact address.
--   * "women only" requests can be accepted only by women (self-declared; a filter, not a guarantee).
--   * trust_level(): New 0, Known 1, Trusted 2, Guardian 3. Sharing a spot needs Known, carrying a
--     relay will need Trusted. One function holds every threshold so they are easy to change.

-- ---------- Trust levels ----------
create table public.trust_vouches (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  level integer not null check (level between 1 and 3),
  by_user uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.trust_strikes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 300),
  by_user uuid references public.profiles (id) on delete set null,
  cleared boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.trust_vouches enable row level security;
alter table public.trust_strikes enable row level security;
-- no policies: only the functions below (and the admins' functions) touch these tables

create function public.trust_level(p_user uuid)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles;
  v integer := 0;
  v_vouch integer;
begin
  select * into p from public.profiles where id = p_user;
  if p.id is null then return 0; end if;
  -- an open strike (last 90 days) puts the person back to New until an admin clears it
  if exists (
    select 1 from public.trust_strikes
    where user_id = p_user and not cleared and created_at > now() - interval '90 days'
  ) then return 0; end if;
  -- Known: institution email, or has helped once, or has been here a week
  if p.verified or p.helps_given >= 1 or p.created_at < now() - interval '7 days' then v := 1; end if;
  -- Trusted: a real record of good help
  if p.helps_given >= 5 and p.rating_count >= 3
     and p.rating_sum::numeric / p.rating_count >= 4
     and p.created_at < now() - interval '14 days' then v := 2; end if;
  select level into v_vouch from public.trust_vouches where user_id = p_user;
  return greatest(v, coalesce(v_vouch, 0));
end;
$$;

create function public.my_trust()
returns integer language sql stable security definer set search_path = '' as $$
  select public.trust_level(auth.uid());
$$;

-- An admin (or a circle admin, up to Trusted) vouches for someone: how a small circle gets its first
-- Trusted people. Level 0 removes the vouch.
create function public.vouch_user(p_user uuid, p_level integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_level not between 0 and 3 then raise exception 'Level must be 0 to 3'; end if;
  if p_user = auth.uid() then raise exception 'You can''t vouch for yourself'; end if;
  if public.is_app_admin() then
    null;
  elsif p_level <= 2 and exists (
    select 1 from public.circle_members a
    join public.circle_members b on b.circle_id = a.circle_id
    where a.user_id = auth.uid() and a.role = 'admin' and b.user_id = p_user
  ) then
    null;
  else
    raise exception 'Only an admin can vouch for someone';
  end if;
  if p_level = 0 then
    delete from public.trust_vouches where user_id = p_user;
  else
    insert into public.trust_vouches (user_id, level, by_user) values (p_user, p_level, auth.uid())
    on conflict (user_id) do update set level = excluded.level, by_user = excluded.by_user, created_at = now();
  end if;
end;
$$;

-- Only app admins give strikes (a report alone never does).
create function public.add_strike(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Only an admin can do this'; end if;
  insert into public.trust_strikes (user_id, reason, by_user)
  values (p_user, left(coalesce(p_reason, ''), 300), auth.uid());
end;
$$;

create function public.clear_strikes(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Only an admin can do this'; end if;
  update public.trust_strikes set cleared = true where user_id = p_user and not cleared;
end;
$$;

-- ---------- New columns on posts ----------
alter table public.posts
  add column women_only boolean not null default false,
  add column meet_label text not null default '' check (char_length(meet_label) <= 80),
  add column meet_lat double precision,
  add column meet_lng double precision,
  add column has_dest boolean not null default false;

-- ---------- Relay drop-off moves into the vault ----------
alter table public.post_locations
  add column dest_lat double precision,
  add column dest_lng double precision;

update public.post_locations l
  set dest_lat = p.dest_lat, dest_lng = p.dest_lng
  from public.posts p
  where p.id = l.post_id and p.dest_lat is not null;
update public.posts set has_dest = true where dest_lat is not null;
alter table public.posts drop column dest_lat, drop column dest_lng;

-- hop rows keep only blurred points (about 200 m cells), also for old relays
update public.relay_hops set
  pickup_lat = floor(pickup_lat / 0.002) * 0.002 + 0.001,
  pickup_lng = floor(pickup_lng / 0.002) * 0.002 + 0.001,
  drop_lat = floor(drop_lat / 0.002) * 0.002 + 0.001,
  drop_lng = floor(drop_lng / 0.002) * 0.002 + 0.001;

create or replace function public.set_relay_destination(
  p_post uuid, p_label text, p_lat double precision, p_lng double precision
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_lat is null or p_lng is null or p_lat not between 20 and 27 or p_lng not between 88 and 93 then
    raise exception 'Choose a drop-off place in Bangladesh';
  end if;
  update public.posts
    set dest_label = left(coalesce(trim(p_label), ''), 80), has_dest = true
    where id = p_post and author_id = auth.uid() and category = 'relay' and status = 'open';
  if not found then raise exception 'Only the person asking can set the drop-off of an open relay'; end if;
  update public.post_locations set dest_lat = p_lat, dest_lng = p_lng where post_id = p_post;
end;
$$;

-- ---------- The vault ----------
create table public.spot_grants (
  post_id uuid not null references public.posts (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  revoked boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (post_id, viewer_id)
);
alter table public.spot_grants enable row level security;
-- no policies: only the functions below read or write grants

create function public.can_see_spot(p_post uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post
      and (
        p.author_id = auth.uid()
        or exists (
          select 1 from public.spot_grants g
          where g.post_id = p.id and g.viewer_id = auth.uid()
            and not g.revoked and g.expires_at > now()
            and (p.status in ('open', 'matched')
                 or (p.status = 'done' and p.done_at > now() - interval '1 hour'))
        )
      )
  );
$$;

drop policy "Only the author and the matched partner see the exact spot" on public.post_locations;
drop policy "Relay carriers see the exact pickup" on public.post_locations;
create policy "The author and the people they share it with see the exact spot" on public.post_locations
  for select to authenticated using (public.can_see_spot(post_id));

-- The person who posted shares the exact spot with ONE matched person, for 6 hours.
create function public.share_spot(p_post uuid, p_viewer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  v_need integer;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null or v.author_id <> auth.uid() then
    raise exception 'Only the person who posted can share the exact spot';
  end if;
  if v.status <> 'matched' then raise exception 'You can share the exact spot once someone is matched'; end if;
  if p_viewer = auth.uid() then raise exception 'That is you'; end if;
  if not (
    p_viewer in (v.helper_id, v.requester_id)
    or exists (
      select 1 from public.relay_hops h
      where h.post_id = p_post and h.carrier_id = p_viewer and h.status in ('accepted', 'carrying')
    )
  ) then
    raise exception 'You can only share it with your helper or relay carrier';
  end if;
  if public.is_blocked_between(p_viewer) then raise exception 'You can''t share with this person'; end if;
  v_need := case when v.category = 'relay' then 2 else 1 end;
  if public.trust_level(p_viewer) < v_need then
    raise exception 'This person is still new here. Meet at the public meeting point first';
  end if;
  insert into public.spot_grants (post_id, viewer_id, expires_at)
  values (p_post, p_viewer, now() + interval '6 hours')
  on conflict (post_id, viewer_id)
    do update set expires_at = excluded.expires_at, revoked = false;
end;
$$;

-- Hide it again: one person, or everyone when p_viewer is null.
create function public.hide_spot(p_post uuid, p_viewer uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.posts where id = p_post and author_id = auth.uid()) then
    raise exception 'Only the person who posted can hide the spot';
  end if;
  update public.spot_grants set revoked = true
  where post_id = p_post and (p_viewer is null or viewer_id = p_viewer);
end;
$$;

-- Who can currently see my spot (for the Share / Hide buttons).
create function public.spot_viewers(p_post uuid)
returns table (viewer_id uuid, expires_at timestamptz) language sql stable security definer set search_path = '' as $$
  select g.viewer_id, g.expires_at from public.spot_grants g
  join public.posts p on p.id = g.post_id
  where g.post_id = p_post and p.author_id = auth.uid() and not g.revoked and g.expires_at > now();
$$;

-- Keep what already works: people already matched when this ships keep their access for 6 hours.
insert into public.spot_grants (post_id, viewer_id, expires_at)
select p.id, t.u, now() + interval '6 hours'
from public.posts p
cross join lateral (values (p.helper_id), (p.requester_id)) as t(u)
where p.status = 'matched' and t.u is not null and t.u <> p.author_id
on conflict do nothing;
insert into public.spot_grants (post_id, viewer_id, expires_at)
select p.id, h.carrier_id, now() + interval '6 hours'
from public.relay_hops h join public.posts p on p.id = h.post_id
where p.status = 'matched' and h.status in ('accepted', 'carrying') and h.carrier_id <> p.author_id
on conflict do nothing;

-- ---------- create_post: public meet point + women-only ----------
drop function public.create_post(uuid, text, text, text, text, text[], text, integer, integer, text,
  double precision, double precision, boolean, text);

create function public.create_post(
  p_circle uuid, p_type text, p_category text, p_title text, p_body text,
  p_tags text[], p_urgency text, p_credits integer, p_minutes integer,
  p_place_label text, p_lat double precision, p_lng double precision,
  p_ai_drafted boolean default false, p_study_hint text default null,
  p_women_only boolean default false, p_meet_label text default '',
  p_meet_lat double precision default null, p_meet_lng double precision default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_balance integer;
  cell constant double precision := 0.002; -- about 200 m
begin
  if not public.is_member(p_circle) then raise exception 'Join this circle first'; end if;
  if p_type = 'ask' then
    select credits into v_balance from public.profiles where id = auth.uid();
    if v_balance < p_credits then
      raise exception 'You have % credits and this needs %. Help someone to earn more.', v_balance, p_credits;
    end if;
  end if;

  insert into public.posts (
    author_id, circle_id, type, category, title, body, tags, urgency, credits, minutes,
    place_label, approx_lat, approx_lng, requester_id, helper_id, ai_drafted, study_hint,
    women_only, meet_label, meet_lat, meet_lng
  ) values (
    auth.uid(), p_circle, p_type, p_category, trim(p_title), coalesce(trim(p_body), ''),
    coalesce(p_tags, '{}'), p_urgency, p_credits, p_minutes, coalesce(trim(p_place_label), ''),
    -- snap to the centre of a ~200 m grid cell so the exact spot stays hidden
    floor(p_lat / cell) * cell + cell / 2,
    floor(p_lng / cell) * cell + cell / 2,
    case when p_type = 'ask' then auth.uid() end,
    case when p_type = 'offer' then auth.uid() end,
    p_ai_drafted, p_study_hint,
    coalesce(p_women_only, false), left(coalesce(trim(p_meet_label), ''), 80),
    case when p_meet_label is not null and trim(p_meet_label) <> '' then p_meet_lat end,
    case when p_meet_label is not null and trim(p_meet_label) <> '' then p_meet_lng end
  ) returning id into v_id;

  insert into public.post_locations (post_id, lat, lng) values (v_id, p_lat, p_lng);
  return v_id;
end;
$$;
revoke execute on function public.create_post(uuid, text, text, text, text, text[], text, integer,
  integer, text, double precision, double precision, boolean, text, boolean, text,
  double precision, double precision) from public, anon;
grant execute on function public.create_post(uuid, text, text, text, text, text[], text, integer,
  integer, text, double precision, double precision, boolean, text, boolean, text,
  double precision, double precision) to authenticated;

-- ---------- accept_post: women-only + blocked people ----------
-- Same as the quick-scan version, plus two checks.
create or replace function public.accept_post(p_post uuid, p_via text default 'browse')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  v_requester uuid;
  v_balance integer;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null or not (public.is_member(v.circle_id) or v.open_nearby) then
    raise exception 'Post not found';
  end if;
  if v.status <> 'open' then raise exception 'Someone already took this one'; end if;
  if v.author_id = auth.uid() then raise exception 'You can''t accept your own post'; end if;
  if v.expires_at < now() then raise exception 'This post has expired'; end if;
  if public.is_blocked_between(v.author_id) then raise exception 'Post not found'; end if;
  if v.women_only and not public.is_woman(auth.uid()) then
    raise exception 'This request is set for women helpers only';
  end if;

  v_requester := case when v.type = 'ask' then v.author_id else auth.uid() end;
  select credits into v_balance from public.profiles where id = v_requester for update;
  if v_balance < v.credits then
    if v_requester = auth.uid() then
      raise exception 'You need % credits for this. Help someone to earn more.', v.credits;
    else
      raise exception 'The requester is out of credits right now';
    end if;
  end if;

  update public.profiles set credits = credits - v.credits where id = v_requester;
  insert into public.credit_ledger (user_id, post_id, amount, kind, note)
  values (v_requester, v.id, -v.credits, 'hold', 'Held until the QR handshake');

  update public.posts set
    status = 'matched',
    requester_id = v_requester,
    helper_id = case when v.type = 'ask' then auth.uid() else v.author_id end,
    matched_via = case when p_via in ('on_the_way', 'nearby', 'browse', 'suggested') then p_via else 'browse' end,
    matched_at = now()
  where id = v.id;
end;
$$;

-- ---------- Who may call what ----------
revoke execute on function public.trust_level(uuid) from public, anon;
revoke execute on function public.my_trust() from public, anon;
revoke execute on function public.vouch_user(uuid, integer) from public, anon;
revoke execute on function public.add_strike(uuid, text) from public, anon;
revoke execute on function public.clear_strikes(uuid) from public, anon;
revoke execute on function public.can_see_spot(uuid) from public, anon;
revoke execute on function public.share_spot(uuid, uuid) from public, anon;
revoke execute on function public.hide_spot(uuid, uuid) from public, anon;
revoke execute on function public.spot_viewers(uuid) from public, anon;
grant execute on function public.trust_level(uuid) to authenticated;
grant execute on function public.my_trust() to authenticated;
grant execute on function public.vouch_user(uuid, integer) to authenticated;
grant execute on function public.add_strike(uuid, text) to authenticated;
grant execute on function public.clear_strikes(uuid) to authenticated;
grant execute on function public.can_see_spot(uuid) to authenticated;
grant execute on function public.share_spot(uuid, uuid) to authenticated;
grant execute on function public.hide_spot(uuid, uuid) to authenticated;
grant execute on function public.spot_viewers(uuid) to authenticated;
