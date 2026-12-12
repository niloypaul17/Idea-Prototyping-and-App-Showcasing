-- Kudos instead of credits (Haatmilao v2, phase 2).
--
-- Credits used to be an economy: the asker paid (escrow) and the helper earned. That made helping a
-- chore and blocked people with an empty balance. Now:
--   * Nothing is spent, held or refunded, and nothing is blocked by a balance.
--   * profiles.credits stays as a plain running total of what a person earned ("Kudos points") and
--     credit_ledger stays as the internal event log. The streak, the games and the tour rewards
--     read and write them exactly as before, so they keep working.
--   * Kudos cards are the thing people see: after a help, the person who got it thanks the helper
--     with a sticker and a short note. Cards are counted, shown on the profile and ranked weekly.
--   * Trust Levels can no longer be farmed with two accounts: helps and ratings must come from
--     at least 3 different people.
-- Every function below is the NEWEST version of itself with only the money lines removed.

-- ---------- create_post: no balance check ----------
create or replace function public.create_post(
  p_circle uuid, p_type text, p_category text, p_title text, p_body text,
  p_tags text[], p_urgency text, p_credits integer, p_minutes integer,
  p_place_label text, p_lat double precision, p_lng double precision,
  p_ai_drafted boolean default false, p_study_hint text default null,
  p_women_only boolean default false, p_meet_label text default '',
  p_meet_lat double precision default null, p_meet_lng double precision default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  cell constant double precision := 0.002; -- about 200 m
begin
  if not public.is_member(p_circle) then raise exception 'Join this circle first'; end if;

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

-- ---------- accept_post: no hold ----------
create or replace function public.accept_post(p_post uuid, p_via text default 'browse')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  v_requester uuid;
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
  update public.posts set
    status = 'matched',
    requester_id = v_requester,
    helper_id = case when v.type = 'ask' then auth.uid() else v.author_id end,
    matched_via = case when p_via in ('on_the_way', 'nearby', 'browse', 'suggested') then p_via else 'browse' end,
    matched_at = now()
  where id = v.id;
end;
$$;

-- ---------- cancel_post: nothing to give back ----------
create or replace function public.cancel_post(p_post uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null then raise exception 'Post not found'; end if;

  if v.status = 'open' and v.author_id = auth.uid() then
    update public.posts set status = 'cancelled' where id = v.id;
    return;
  end if;

  if v.status = 'matched' and auth.uid() in (v.requester_id, v.helper_id) then
    if auth.uid() = v.author_id then
      update public.posts set status = 'cancelled' where id = v.id;
    else
      -- the partner stepped back: the post opens again for someone else
      update public.posts set
        status = 'open', matched_at = null, matched_via = null,
        requester_id = case when v.type = 'ask' then v.author_id end,
        helper_id = case when v.type = 'offer' then v.author_id end
      where id = v.id;
    end if;
    return;
  end if;

  raise exception 'You can''t cancel this post';
end;
$$;

-- ---------- relay: no hold, no refund, every carrier still earns at least 1 point ----------
create or replace function public.store_relay_plan(p_post uuid, p_hops jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  n integer := jsonb_array_length(p_hops);
  i integer;
  h jsonb;
  share integer;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null or v.category <> 'relay' or v.status <> 'open' then
    raise exception 'This relay can''t be planned now';
  end if;
  if n < 1 or n > 3 then raise exception 'A relay has 1 to 3 hops'; end if;

  delete from public.relay_hops where post_id = p_post;
  for i in 0 .. n - 1 loop
    h := p_hops -> i;
    share := greatest(1, v.credits / n + case when i < v.credits % n then 1 else 0 end);
    insert into public.relay_hops (
      post_id, hop_no, carrier_id, pickup_label, pickup_lat, pickup_lng,
      drop_label, drop_lat, drop_lng, pickup_at, drop_at, credits
    ) values (
      p_post, i + 1, (h ->> 'carrier_id')::uuid, left(h ->> 'pickup_label', 80),
      (h ->> 'pickup_lat')::double precision, (h ->> 'pickup_lng')::double precision,
      left(h ->> 'drop_label', 80),
      (h ->> 'drop_lat')::double precision, (h ->> 'drop_lng')::double precision,
      (h ->> 'pickup_at')::timestamptz, (h ->> 'drop_at')::timestamptz, share
    );
  end loop;

  update public.posts
    set status = 'matched', matched_via = 'relay', requester_id = v.author_id, matched_at = now()
    where id = p_post;
end;
$$;

create or replace function public.decline_relay_hop(p_hop uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  hp public.relay_hops;
  v public.posts;
begin
  select * into hp from public.relay_hops where id = p_hop and carrier_id = auth.uid();
  if hp.id is null then raise exception 'Hop not found'; end if;
  select * into v from public.posts where id = hp.post_id for update;
  if exists (select 1 from public.relay_hops where post_id = v.id and status in ('carrying', 'delivered')) then
    raise exception 'The item is already moving; ask the person holding it what to do';
  end if;

  insert into public.relay_declines (post_id, user_id) values (v.id, auth.uid()) on conflict do nothing;
  delete from public.relay_hops where post_id = v.id;
  delete from public.relay_codes where post_id = v.id;
  update public.posts
    set status = 'open', matched_via = null, matched_at = null, requester_id = v.author_id
    where id = v.id;
end;
$$;

create or replace function public.admin_resolve_dispute(p_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  d public.relay_disputes;
begin
  if not public.is_app_admin() then raise exception 'Only an admin can do this'; end if;
  if p_action not in ('dismiss', 'confirm') then raise exception 'Unknown action'; end if;
  select * into d from public.relay_disputes where id = p_id for update;
  if d.id is null or d.status <> 'open' then raise exception 'This dispute is already decided'; end if;

  if p_action = 'dismiss' then
    update public.trust_strikes set cleared = true where dispute_id = d.id;
    update public.posts set relay_frozen = false where id = d.post_id;
    update public.relay_disputes set status = 'dismissed', decided_by = auth.uid(), decided_at = now() where id = d.id;
  else
    update public.posts set status = 'cancelled' where id = d.post_id;
    update public.relay_disputes set status = 'confirmed', decided_by = auth.uid(), decided_at = now() where id = d.id;
  end if;
end;
$$;

-- ---------- Trust levels that two friends cannot farm ----------
-- Trusted needs real record: 5+ helps for at least 3 different people, and ratings from at least
-- 3 different people averaging 4 or more. Kudos cards do not count (they are given freely).
create or replace function public.trust_level(p_user uuid)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles;
  v integer := 0;
  v_vouch integer;
  v_people integer;
  v_raters integer;
  v_avg numeric;
begin
  select * into p from public.profiles where id = p_user;
  if p.id is null then return 0; end if;
  if exists (
    select 1 from public.trust_strikes
    where user_id = p_user and not cleared and created_at > now() - interval '90 days'
  ) then return 0; end if;
  if p.verified or p.helps_given >= 1 or p.created_at < now() - interval '7 days' then v := 1; end if;

  select count(distinct who) into v_people from (
    select requester_id as who from public.posts
      where helper_id = p_user and status = 'done' and requester_id is not null
    union all
    select po.author_id from public.relay_hops h join public.posts po on po.id = h.post_id
      where h.carrier_id = p_user and h.status = 'delivered'
  ) t;
  select count(distinct rater_id), coalesce(avg(stars), 0) into v_raters, v_avg
    from public.ratings where ratee_id = p_user and rater_id <> p_user;
  if p.helps_given >= 5 and v_people >= 3 and v_raters >= 3 and v_avg >= 4
     and p.created_at < now() - interval '14 days' then v := 2; end if;

  select level into v_vouch from public.trust_vouches where user_id = p_user;
  return greatest(v, coalesce(v_vouch, 0));
end;
$$;

-- What the person needs for the next level (shown on the Kudos page).
create function public.my_trust_progress()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles;
  v_people integer;
  v_raters integer;
  v_avg numeric;
begin
  select * into p from public.profiles where id = auth.uid();
  select count(distinct who) into v_people from (
    select requester_id as who from public.posts
      where helper_id = auth.uid() and status = 'done' and requester_id is not null
    union all
    select po.author_id from public.relay_hops h join public.posts po on po.id = h.post_id
      where h.carrier_id = auth.uid() and h.status = 'delivered'
  ) t;
  select count(distinct rater_id), coalesce(avg(stars), 0) into v_raters, v_avg
    from public.ratings where ratee_id = auth.uid() and rater_id <> auth.uid();
  return jsonb_build_object(
    'level', public.trust_level(auth.uid()),
    'helps', coalesce(p.helps_given, 0),
    'people_helped', v_people,
    'raters', v_raters,
    'avg_rating', round(v_avg, 1),
    'days_here', extract(day from now() - p.created_at)::integer,
    'verified', coalesce(p.verified, false),
    'struck', exists (select 1 from public.trust_strikes
                      where user_id = auth.uid() and not cleared and created_at > now() - interval '90 days')
  );
end;
$$;

-- For the admin person page: level, vouch, open strikes.
create function public.admin_trust_info(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Only an admin can do this'; end if;
  return jsonb_build_object(
    'level', public.trust_level(p_user),
    'vouched', (select level from public.trust_vouches where user_id = p_user),
    'strikes', (select count(*) from public.trust_strikes
                where user_id = p_user and not cleared and created_at > now() - interval '90 days')
  );
end;
$$;

-- ---------- Kudos cards ----------
create table public.kudos_cards (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  sticker text not null check (sticker in ('thanks', 'lifesaver', 'speedy', 'kind', 'genius', 'teamwork')),
  note text not null default '' check (char_length(note) <= 120),
  created_at timestamptz not null default now(),
  check (from_user <> to_user),
  unique (post_id, from_user, to_user)
);
create index kudos_to_idx on public.kudos_cards (to_user, created_at desc);
alter table public.kudos_cards enable row level security;
-- no policies: cards are read and written only through the functions below

-- Only the person who got the help, only after it is done, once per helper per request.
create function public.give_kudos(p_post uuid, p_sticker text, p_note text default '', p_to uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  v_to uuid;
  v_note text := left(trim(coalesce(p_note, '')), 120);
begin
  select * into v from public.posts where id = p_post;
  if v.id is null or v.status <> 'done' or v.requester_id is distinct from auth.uid() then
    raise exception 'Only the person who got the help can say thanks, once it is done';
  end if;
  if v.category = 'relay' then
    v_to := p_to;
    if v_to is null or not exists (
      select 1 from public.relay_hops where post_id = p_post and carrier_id = v_to and status = 'delivered'
    ) then raise exception 'Choose one of the carriers'; end if;
  else
    v_to := v.helper_id;
  end if;
  if v_to is null or v_to = auth.uid() then raise exception 'There is nobody to thank here'; end if;
  if v_note ~ '\d{7,}' or v_note like '%@%' then
    raise exception 'Please leave phone numbers and emails out of a thank-you note';
  end if;
  insert into public.kudos_cards (post_id, from_user, to_user, sticker, note)
  values (p_post, auth.uid(), v_to, p_sticker, v_note);
exception when unique_violation then
  raise exception 'You already said thanks for this one';
end;
$$;

-- A person's Kudos: the total and the latest cards (anyone signed in can read praise).
create function public.kudos_for(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'total', (select count(*) from public.kudos_cards where to_user = p_user),
    'stickers', coalesce((select jsonb_object_agg(sticker, n) from (
        select sticker, count(*) as n from public.kudos_cards where to_user = p_user group by sticker) s), '{}'::jsonb),
    'latest', coalesce((select jsonb_agg(row_to_json(c)) from (
        select k.sticker, k.note, k.created_at, split_part(coalesce(pr.full_name, ''), ' ', 1) as from_name
        from public.kudos_cards k left join public.profiles pr on pr.id = k.from_user
        where k.to_user = p_user order by k.created_at desc limit 5) c), '[]'::jsonb)
  );
$$;

-- The week's most thanked people in a circle (members only).
create function public.kudos_board(p_circle uuid)
returns table (user_id uuid, full_name text, cards bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(p_circle) then raise exception 'Not your circle'; end if;
  return query
    select k.to_user, pr.full_name, count(*)
    from public.kudos_cards k
    join public.circle_members m on m.user_id = k.to_user and m.circle_id = p_circle
    join public.profiles pr on pr.id = k.to_user
    where k.created_at > now() - interval '7 days'
    group by k.to_user, pr.full_name
    order by count(*) desc, pr.full_name
    limit 10;
end;
$$;

-- Which requests I have not thanked yet (for a gentle prompt on the request page).
create function public.can_give_kudos(p_post uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p
    where p.id = p_post and p.status = 'done' and p.requester_id = auth.uid() and p.category <> 'relay'
      and p.helper_id is not null)
    and not exists (select 1 from public.kudos_cards where post_id = p_post and from_user = auth.uid());
$$;

-- ---------- Who may call what ----------
revoke execute on function public.my_trust_progress() from public, anon;
revoke execute on function public.admin_trust_info(uuid) from public, anon;
revoke execute on function public.give_kudos(uuid, text, text, uuid) from public, anon;
revoke execute on function public.kudos_for(uuid) from public, anon;
revoke execute on function public.kudos_board(uuid) from public, anon;
revoke execute on function public.can_give_kudos(uuid) from public, anon;
grant execute on function public.my_trust_progress() to authenticated;
grant execute on function public.admin_trust_info(uuid) to authenticated;
grant execute on function public.give_kudos(uuid, text, text, uuid) to authenticated;
grant execute on function public.kudos_for(uuid) to authenticated;
grant execute on function public.kudos_board(uuid) to authenticated;
grant execute on function public.can_give_kudos(uuid) to authenticated;
