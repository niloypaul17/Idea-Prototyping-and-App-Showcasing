-- Haatmilao core schema
-- Profiles, circles, posts (with hidden exact location), on-the-way matching,
-- chat, time-credit ledger with escrow, QR handshakes and ratings.
--
-- Security model: Row Level Security is on for every table. Users can read what
-- their circles share, and they change data mostly through the SECURITY DEFINER
-- functions below, which check every rule before writing (who may accept, who
-- pays, whether the handshake code is valid). Credits can never be edited directly.

-- ============================================================
-- Tables
-- ============================================================

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 60),
  bio text not null default '' check (char_length(bio) <= 280),
  skills text[] not null default '{}',
  verified boolean not null default false, -- signed up with an institution email (.edu, .ac.bd)
  credits integer not null default 0 check (credits >= 0), -- balance; changed only by the functions below
  helps_given integer not null default 0,
  rating_sum integer not null default 0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  kind text not null default 'campus'
    check (kind in ('campus', 'office', 'neighbourhood', 'club', 'trip', 'other')),
  code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  center_lat double precision,
  center_lng double precision,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.circle_members (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  circle_id uuid not null references public.circles (id) on delete cascade,
  type text not null default 'ask' check (type in ('ask', 'offer')),
  category text not null check (category in (
    'study', 'campus', 'relay', 'ride', 'tour', 'adda', 'work',
    'jobs', 'urgent', 'borrow', 'lost', 'relief'
  )),
  title text not null check (char_length(title) between 3 and 80),
  body text not null default '' check (char_length(body) <= 600),
  tags text[] not null default '{}',
  urgency text not null default 'normal' check (urgency in ('low', 'normal', 'high')),
  credits integer not null default 1 check (credits between 1 and 8),
  minutes integer not null default 15 check (minutes between 5 and 240),
  place_label text not null default '' check (char_length(place_label) <= 80),
  -- Blurred position (snapped to a ~200 m grid cell). The exact point is in post_locations.
  approx_lat double precision not null,
  approx_lng double precision not null,
  status text not null default 'open' check (status in ('open', 'matched', 'done', 'cancelled')),
  requester_id uuid references public.profiles (id), -- who gets help and pays
  helper_id uuid references public.profiles (id), -- who helps and earns
  matched_via text check (matched_via in ('on_the_way', 'nearby', 'browse', 'suggested')),
  ai_drafted boolean not null default false,
  study_hint text,
  matched_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 day'
);

-- Exact location of a post. Only the author and the matched partner can read it.
create table public.post_locations (
  post_id uuid primary key references public.posts (id) on delete cascade,
  lat double precision not null,
  lng double precision not null
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000),
  image_path text,
  created_at timestamptz not null default now(),
  check (char_length(body) > 0 or image_path is not null)
);

-- Every credit that moves is one row here. The balance in profiles.credits is the sum.
create table public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid references public.posts (id) on delete set null,
  amount integer not null,
  kind text not null check (kind in ('welcome', 'hold', 'refund', 'earn')),
  note text not null default '',
  created_at timestamptz not null default now()
);

-- One-time 6-digit code shown as a QR by the helper and scanned by the requester.
create table public.handshakes (
  post_id uuid primary key references public.posts (id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  rater_id uuid not null references public.profiles (id) on delete cascade,
  ratee_id uuid not null references public.profiles (id) on delete cascade,
  stars integer not null check (stars between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 280),
  created_at timestamptz not null default now(),
  unique (post_id, rater_id)
);

-- A trip someone is making (or a saved daily route). Private: only the owner reads it.
-- Matching functions read it on the owner's behalf and reveal only an ETA and a reason.
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  from_label text not null default '' check (char_length(from_label) <= 80),
  from_lat double precision not null,
  from_lng double precision not null,
  to_label text not null default '' check (char_length(to_label) <= 80),
  to_lat double precision not null,
  to_lng double precision not null,
  mode text not null default 'walk' check (mode in ('walk', 'rickshaw', 'bike', 'bus', 'car')),
  leaves_at timestamptz not null default now(),
  repeat_daily boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Where a user was last seen (only while the app is open and they allowed location).
create table public.presence (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);

-- Log of AI calls: used for the per-user rate limit, the cache and the ICRPSET evaluation.
create table public.ai_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  task text not null default 'writer',
  input text not null,
  input_hash text not null,
  provider text not null, -- gemini | groq | cache | none
  model text,
  ok boolean not null,
  latency_ms integer,
  result jsonb,
  error text,
  created_at timestamptz not null default now()
);

-- ============================================================
-- Indexes
-- ============================================================

create index posts_circle_status_idx on public.posts (circle_id, status, created_at desc);
create index posts_author_idx on public.posts (author_id);
create index posts_requester_idx on public.posts (requester_id);
create index posts_helper_idx on public.posts (helper_id);
create index circle_members_user_idx on public.circle_members (user_id);
create index messages_post_idx on public.messages (post_id, created_at);
create index credit_ledger_user_idx on public.credit_ledger (user_id, created_at desc);
create index ratings_ratee_idx on public.ratings (ratee_id);
create index trips_user_idx on public.trips (user_id);
create index trips_active_idx on public.trips (active, leaves_at);
create index ai_requests_user_idx on public.ai_requests (user_id, created_at desc);
create index ai_requests_hash_idx on public.ai_requests (input_hash) where ok;

-- ============================================================
-- Helper functions
-- ============================================================

-- Is the current user a member of this circle? (SECURITY DEFINER avoids recursive RLS.)
create function public.is_member(p_circle uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.circle_members
    where circle_id = p_circle and user_id = auth.uid()
  );
$$;

-- Is the current user the author or the matched partner of this post?
create function public.is_participant(p_post uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post
      and auth.uid() in (p.author_id, p.requester_id, p.helper_id)
  );
$$;

-- Average travel speed in metres per minute for each mode.
create function public.mode_speed(p_mode text)
returns double precision language sql immutable set search_path = '' as $$
  select case p_mode
    when 'walk' then 80
    when 'rickshaw' then 150
    when 'bike' then 250
    when 'bus' then 300
    else 400
  end::double precision;
$$;

-- How well does point P fit a straight route A -> B?
-- off_route_m: shortest distance from P to the route line.
-- along_m: how far along the route (from A) that closest point is.
-- At city scale we can treat the earth as flat around A (equirectangular projection).
create function public.route_fit(
  a_lat double precision, a_lng double precision,
  b_lat double precision, b_lng double precision,
  p_lat double precision, p_lng double precision,
  out off_route_m double precision, out along_m double precision
) language plpgsql immutable set search_path = '' as $$
declare
  k_lat constant double precision := 110540;              -- metres per degree of latitude
  k_lng double precision := 111320 * cos(radians(a_lat)); -- metres per degree of longitude here
  bx double precision := (b_lng - a_lng) * k_lng;          -- B relative to A, in metres
  by_ double precision := (b_lat - a_lat) * k_lat;
  px double precision := (p_lng - a_lng) * k_lng;          -- P relative to A, in metres
  py double precision := (p_lat - a_lat) * k_lat;
  len2 double precision := bx * bx + by_ * by_;
  t double precision;                                     -- 0 = at A, 1 = at B
begin
  if len2 = 0 then
    t := 0;
  else
    t := greatest(0, least(1, (px * bx + py * by_) / len2));
  end if;
  off_route_m := sqrt((px - t * bx) ^ 2 + (py - t * by_) ^ 2);
  along_m := t * sqrt(len2);
end;
$$;

-- ============================================================
-- New users: profile + 3 welcome credits
-- ============================================================

create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, verified, credits)
  values (
    new.id,
    left(coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(coalesce(new.email, ''), '@', 1)
    ), 60),
    coalesce(new.email, '') ~* '\.(edu|edu\.bd|ac\.bd)$',
    3
  );
  insert into public.credit_ledger (user_id, amount, kind, note)
  values (new.id, 3, 'welcome', 'Welcome credits');
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ============================================================
-- Circles
-- ============================================================

create function public.create_circle(
  p_name text, p_kind text default 'campus',
  p_lat double precision default null, p_lng double precision default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  insert into public.circles (name, kind, center_lat, center_lng, created_by)
  values (trim(p_name), p_kind, p_lat, p_lng, auth.uid())
  returning id into v_id;
  insert into public.circle_members (circle_id, user_id, role) values (v_id, auth.uid(), 'admin');
  return v_id;
end;
$$;

create function public.join_circle(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  select id into v_id from public.circles where code = upper(trim(p_code));
  if v_id is null then raise exception 'No circle has that code'; end if;
  insert into public.circle_members (circle_id, user_id)
  values (v_id, auth.uid())
  on conflict do nothing;
  return v_id;
end;
$$;

-- ============================================================
-- Posts
-- ============================================================

create function public.create_post(
  p_circle uuid, p_type text, p_category text, p_title text, p_body text,
  p_tags text[], p_urgency text, p_credits integer, p_minutes integer,
  p_place_label text, p_lat double precision, p_lng double precision,
  p_ai_drafted boolean default false, p_study_hint text default null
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
    place_label, approx_lat, approx_lng, requester_id, helper_id, ai_drafted, study_hint
  ) values (
    auth.uid(), p_circle, p_type, p_category, trim(p_title), coalesce(trim(p_body), ''),
    coalesce(p_tags, '{}'), p_urgency, p_credits, p_minutes, coalesce(trim(p_place_label), ''),
    -- snap to the centre of a ~200 m grid cell so the exact spot stays hidden
    floor(p_lat / cell) * cell + cell / 2,
    floor(p_lng / cell) * cell + cell / 2,
    case when p_type = 'ask' then auth.uid() end,
    case when p_type = 'offer' then auth.uid() end,
    p_ai_drafted, p_study_hint
  ) returning id into v_id;

  insert into public.post_locations (post_id, lat, lng) values (v_id, p_lat, p_lng);
  return v_id;
end;
$$;

-- Accept an open post. Credits move from the requester into escrow (a 'hold').
create function public.accept_post(p_post uuid, p_via text default 'browse')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  v_requester uuid;
  v_balance integer;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null or not public.is_member(v.circle_id) then raise exception 'Post not found'; end if;
  if v.status <> 'open' then raise exception 'Someone already took this one'; end if;
  if v.author_id = auth.uid() then raise exception 'You can''t accept your own post'; end if;
  if v.expires_at < now() then raise exception 'This post has expired'; end if;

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

-- Cancel or step back. Held credits always go back to the requester.
create function public.cancel_post(p_post uuid)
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
    update public.profiles set credits = credits + v.credits where id = v.requester_id;
    insert into public.credit_ledger (user_id, post_id, amount, kind, note)
    values (v.requester_id, v.id, v.credits, 'refund', 'Returned: help was cancelled');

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

-- ============================================================
-- QR handshake: proof that both people really met
-- ============================================================

-- The helper asks for a fresh code and shows it as a QR (valid 10 minutes).
create function public.start_handshake(p_post uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  v_code text;
begin
  select * into v from public.posts where id = p_post;
  if v.id is null or v.status <> 'matched' or v.helper_id is distinct from auth.uid() then
    raise exception 'Only the helper can show the handshake code';
  end if;
  v_code := lpad(floor(random() * 1000000)::integer::text, 6, '0');
  insert into public.handshakes (post_id, code, expires_at)
  values (p_post, v_code, now() + interval '10 minutes')
  on conflict (post_id) do update
    set code = excluded.code, created_at = now(), expires_at = excluded.expires_at, used_at = null;
  return v_code;
end;
$$;

-- The requester scans the QR. If the code matches, the help is done and the
-- held credits go to the helper.
create function public.confirm_handshake(p_post uuid, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  h public.handshakes;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null or v.status <> 'matched' or v.requester_id is distinct from auth.uid() then
    raise exception 'Only the person who got help can scan this code';
  end if;
  select * into h from public.handshakes where post_id = p_post;
  if h.post_id is null or h.used_at is not null or h.expires_at < now() then
    raise exception 'This code has expired. Ask your helper to show a new one';
  end if;
  if h.code <> trim(p_code) then raise exception 'That code doesn''t match'; end if;

  update public.handshakes set used_at = now() where post_id = p_post;
  update public.posts set status = 'done', done_at = now() where id = p_post;
  update public.profiles
    set credits = credits + v.credits, helps_given = helps_given + 1
    where id = v.helper_id;
  insert into public.credit_ledger (user_id, post_id, amount, kind, note)
  values (v.helper_id, v.id, v.credits, 'earn', 'Earned with a QR handshake');
end;
$$;

create function public.rate_partner(p_post uuid, p_stars integer, p_comment text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  v_ratee uuid;
begin
  select * into v from public.posts where id = p_post;
  if v.id is null or v.status <> 'done' or auth.uid() not in (v.requester_id, v.helper_id) then
    raise exception 'You can rate only after a finished help';
  end if;
  v_ratee := case when auth.uid() = v.requester_id then v.helper_id else v.requester_id end;
  insert into public.ratings (post_id, rater_id, ratee_id, stars, comment)
  values (p_post, auth.uid(), v_ratee, p_stars, coalesce(p_comment, ''));
  update public.profiles
    set rating_sum = rating_sum + p_stars, rating_count = rating_count + 1
    where id = v_ratee;
exception
  when unique_violation then raise exception 'You already rated this help';
end;
$$;

-- ============================================================
-- On-the-way matching
-- ============================================================

-- Best helpers for a post: people whose trip passes within 600 m of the spot
-- in the next 3 hours, or who are within 1 km right now. Each gets an ETA,
-- a score and a plain reason. Trips stay private: only these results leave.
create function public.suggest_helpers(p_post uuid)
returns table (
  user_id uuid, full_name text, verified boolean, rating numeric, skills text[],
  eta_min integer, detour_m integer, via text, reason text, score numeric
) language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v public.posts;
  v_lat double precision;
  v_lng double precision;
begin
  select * into v from public.posts where id = p_post;
  if v.id is null or not public.is_member(v.circle_id) then raise exception 'Post not found'; end if;
  select l.lat, l.lng into v_lat, v_lng from public.post_locations l where l.post_id = p_post;

  return query
  with members as (
    select m.user_id from public.circle_members m
    where m.circle_id = v.circle_id and m.user_id <> v.author_id
  ),
  on_trip as (
    select t.user_id, 'on_the_way'::text as via, t.to_label, f.off_route_m,
      greatest(0, extract(epoch from (t.leaves_at - now())) / 60)::double precision
        + f.along_m / public.mode_speed(t.mode) as eta
    from public.trips t
    join members mm on mm.user_id = t.user_id
    cross join lateral public.route_fit(t.from_lat, t.from_lng, t.to_lat, t.to_lng, v_lat, v_lng) f
    where t.active
      and t.leaves_at between now() - interval '45 minutes' and now() + interval '3 hours'
      and f.off_route_m <= 600
  ),
  near_now as (
    select pr.user_id, 'nearby'::text, null::text, d.off_route_m, d.off_route_m / 80 as eta
    from public.presence pr
    join members mm on mm.user_id = pr.user_id
    cross join lateral public.route_fit(pr.lat, pr.lng, pr.lat, pr.lng, v_lat, v_lng) d
    where pr.updated_at > now() - interval '30 minutes' and d.off_route_m <= 1000
  ),
  best as ( -- one row per person: their quickest way to the spot
    select distinct on (c.user_id) c.*
    from (select * from on_trip union all select * from near_now) c
    order by c.user_id, c.eta
  ),
  scored as (
    select b.*, p.full_name as name, p.verified as is_verified, p.skills as person_skills,
      case when p.rating_count > 0 then round(p.rating_sum::numeric / p.rating_count, 1) end as avg_rating,
      (select array_agg(s) from unnest(p.skills) s
        where lower(s) = any (select lower(x) from unnest(v.tags || v.category) x)) as matching_skills
    from best b join public.profiles p on p.id = b.user_id
  )
  select s.user_id, s.name, s.is_verified, s.avg_rating, s.person_skills,
    ceil(s.eta)::integer,
    (2 * s.off_route_m)::integer,
    s.via,
    (case when s.via = 'on_the_way'
       then 'Passes this spot in ' || ceil(s.eta)::integer || ' min on the way to ' || coalesce(nullif(s.to_label, ''), 'their stop')
       else 'Is about ' || (round(s.off_route_m / 50) * 50)::integer || ' m away right now'
     end) || coalesce(' · knows ' || array_to_string(s.matching_skills, ', '), ''),
    round((
      100
      - s.eta * 1.5                                   -- sooner is better
      - s.off_route_m / 10                            -- less detour is better
      + 15 * coalesce(cardinality(s.matching_skills), 0) -- the right skills
      + 4 * coalesce(s.avg_rating, 3)                 -- good ratings
      + case when s.is_verified then 5 else 0 end     -- verified email
    )::numeric, 1)
  from scored s
  order by 10 desc
  limit 5;
end;
$$;

-- Open posts along one of my trips, nearest first in time.
create function public.posts_on_my_way(p_trip uuid)
returns table (post_id uuid, eta_min integer, off_route_m integer)
language sql stable security definer set search_path = '' as $$
  select p.id,
    ceil(greatest(0, extract(epoch from (t.leaves_at - now())) / 60)::double precision
      + f.along_m / public.mode_speed(t.mode))::integer,
    f.off_route_m::integer
  from public.trips t
  join public.posts p on p.status = 'open' and p.expires_at > now() and p.author_id <> t.user_id
  join public.post_locations l on l.post_id = p.id
  cross join lateral public.route_fit(t.from_lat, t.from_lng, t.to_lat, t.to_lng, l.lat, l.lng) f
  where t.id = p_trip
    and t.user_id = auth.uid()
    and public.is_member(p.circle_id)
    and f.off_route_m <= 600
  order by 2;
$$;

-- ============================================================
-- Impact (public counters for the About/Impact page)
-- ============================================================

create function public.impact_stats()
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'helps_done', count(*) filter (where status = 'done'),
    'minutes_helped', coalesce(sum(minutes) filter (where status = 'done'), 0),
    'credits_moved', coalesce(sum(credits) filter (where status = 'done'), 0),
    'on_the_way_helps', count(*) filter (where status = 'done' and matched_via in ('on_the_way', 'nearby')),
    'open_requests', count(*) filter (where status = 'open' and expires_at > now()),
    'members', (select count(*) from public.profiles),
    'circles', (select count(*) from public.circles),
    'by_category', (
      select coalesce(json_object_agg(category, n), '{}'::json)
      from (select category, count(*) as n from public.posts where status = 'done' group by category) c
    )
  )
  from public.posts;
$$;

-- ============================================================
-- AI helpers (called by the ai-writer Edge Function with the user's token)
-- ============================================================

-- A cached result for the same text from the last 7 days, if any (any user).
create function public.ai_cache_lookup(p_hash text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select result from public.ai_requests
  where input_hash = p_hash and ok and provider in ('gemini', 'groq')
    and created_at > now() - interval '7 days'
  order by created_at desc
  limit 1;
$$;

-- ============================================================
-- Row Level Security
-- ============================================================

alter table public.profiles enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.posts enable row level security;
alter table public.post_locations enable row level security;
alter table public.messages enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.handshakes enable row level security;
alter table public.ratings enable row level security;
alter table public.trips enable row level security;
alter table public.presence enable row level security;
alter table public.ai_requests enable row level security;

create policy "Profiles are visible to signed-in users" on public.profiles
  for select to authenticated using (true);
create policy "Users edit their own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "Members see their circles" on public.circles
  for select to authenticated using (public.is_member(id));

create policy "Members see who is in their circles" on public.circle_members
  for select to authenticated using (public.is_member(circle_id));

create policy "Members see posts in their circles" on public.posts
  for select to authenticated using (public.is_member(circle_id) or author_id = auth.uid());

create policy "Only the author and the matched partner see the exact spot" on public.post_locations
  for select to authenticated using (public.is_participant(post_id));

create policy "Participants read the chat" on public.messages
  for select to authenticated using (public.is_participant(post_id));
create policy "Participants write to the chat" on public.messages
  for insert to authenticated with check (sender_id = auth.uid() and public.is_participant(post_id));

create policy "Users see their own ledger" on public.credit_ledger
  for select to authenticated using (user_id = auth.uid());

-- handshakes: no policies, so no direct access at all (functions only)

create policy "Ratings are visible to signed-in users" on public.ratings
  for select to authenticated using (true);

create policy "Users manage their own trips" on public.trips
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Users manage their own presence" on public.presence
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Users see their own AI requests" on public.ai_requests
  for select to authenticated using (user_id = auth.uid());
create policy "Users log their own AI requests" on public.ai_requests
  for insert to authenticated with check (user_id = auth.uid());

-- ============================================================
-- Grants: least privilege. Writes go through the functions above.
-- ============================================================

revoke all on all tables in schema public from anon, authenticated;

grant select on public.profiles, public.circles, public.circle_members, public.posts,
  public.post_locations, public.messages, public.credit_ledger, public.ratings,
  public.ai_requests to authenticated;
grant update (full_name, bio, skills) on public.profiles to authenticated;
grant insert on public.messages, public.ai_requests to authenticated;
grant select, insert, update, delete on public.trips, public.presence to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.impact_stats() to anon;

-- ============================================================
-- Realtime: live post status and chat
-- ============================================================

alter publication supabase_realtime add table public.posts, public.messages;

-- ============================================================
-- A starter circle so the first users have somewhere to post
-- ============================================================

insert into public.circles (name, kind, code, center_lat, center_lng)
values ('AIUB Campus', 'campus', 'AIUB26', 23.8223, 90.4273);
