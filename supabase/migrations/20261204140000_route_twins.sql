-- Route Twins: people in your circle who make the same daily trip at the same time
-- (start and end within 600 m, leaving within 20 minutes). Opt-in per trip. They can walk or
-- ride together, as safety buddies, study pairs or standing relay carriers.
--
-- Privacy: trips stay private (RLS: only the owner reads them). Matching runs here, and a twin
-- only learns your first name, your place names, time and how you travel, never coordinates.
-- Full names appear once both agree. Women-only: a trip marked women-only is matched only with
-- women, and is never shown to men. Gender is self-declared, kept in private_details (only you
-- can read your row) and used for nothing else.

alter table public.trips
  add column twins boolean not null default false,
  add column twins_women_only boolean not null default false;

create table public.private_details (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  gender text check (gender in ('female', 'male', 'other')),
  updated_at timestamptz not null default now()
);
alter table public.private_details enable row level security;
create policy "Only I see my private details" on public.private_details
  for select to authenticated using (user_id = auth.uid());
create policy "Only I add my private details" on public.private_details
  for insert to authenticated with check (user_id = auth.uid());
create policy "Only I change my private details" on public.private_details
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.private_details to authenticated;

create table public.twin_links (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  from_trip uuid not null references public.trips (id) on delete cascade,
  to_trip uuid not null references public.trips (id) on delete cascade,
  status text not null default 'asked' check (status in ('asked', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (from_trip, to_trip)
);
alter table public.twin_links enable row level security;
create policy "Both twins see their link" on public.twin_links
  for select to authenticated using (auth.uid() in (from_user, to_user));
create policy "Either twin can remove the link" on public.twin_links
  for delete to authenticated using (auth.uid() in (from_user, to_user));
grant select, delete on public.twin_links to authenticated;
-- links are created and answered only through the functions below

-- minute of the day in Dhaka (UTC+6, no daylight saving)
create function public.dhaka_minute(p_at timestamptz)
returns integer language sql immutable set search_path = '' as $$
  select (extract(hour from p_at at time zone 'Asia/Dhaka') * 60
        + extract(minute from p_at at time zone 'Asia/Dhaka'))::integer;
$$;

create function public.is_woman(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select gender = 'female' from public.private_details where user_id = p_user), false);
$$;
revoke execute on function public.is_woman(uuid) from public, anon, authenticated;

-- My Route Twins, for each of my daily trips that has twins on. Best matches first.
create function public.my_route_twins()
returns table (
  link_id uuid,
  trip_id uuid,
  twin_trip_id uuid,
  first_name text,
  full_name text,
  from_label text,
  to_label text,
  leaves_min integer,
  mode text,
  start_m integer,
  end_m integer,
  minutes_apart integer,
  link_status text,
  i_asked boolean
) language sql stable security definer set search_path = '' as $$
  with mine as (
    select * from public.trips
    where user_id = auth.uid() and active and repeat_daily and twins
  ),
  pairs as (
    select
      t.id as trip_id, o.id as twin_trip_id, o.user_id as twin_user,
      o.from_label, o.to_label, o.mode,
      public.dhaka_minute(o.leaves_at) as leaves_min,
      round((public.route_fit(t.from_lat, t.from_lng, t.from_lat, t.from_lng, o.from_lat, o.from_lng)).off_route_m)::integer as start_m,
      round((public.route_fit(t.to_lat, t.to_lng, t.to_lat, t.to_lng, o.to_lat, o.to_lng)).off_route_m)::integer as end_m,
      least(
        abs(public.dhaka_minute(t.leaves_at) - public.dhaka_minute(o.leaves_at)),
        1440 - abs(public.dhaka_minute(t.leaves_at) - public.dhaka_minute(o.leaves_at))
      ) as minutes_apart
    from mine t
    join public.trips o
      on o.user_id <> t.user_id and o.active and o.repeat_daily and o.twins
    where exists (
        select 1 from public.circle_members a
        join public.circle_members b on b.circle_id = a.circle_id
        where a.user_id = t.user_id and b.user_id = o.user_id
      )
      and (not (t.twins_women_only or o.twins_women_only)
           or (public.is_woman(t.user_id) and public.is_woman(o.user_id)))
  )
  select
    l.id, p.trip_id, p.twin_trip_id,
    split_part(pr.full_name, ' ', 1),
    case when l.status = 'accepted' then pr.full_name end,
    p.from_label, p.to_label, p.leaves_min, p.mode, p.start_m, p.end_m, p.minutes_apart,
    l.status, l.from_user = auth.uid()
  from pairs p
  join public.profiles pr on pr.id = p.twin_user
  left join public.twin_links l
    on (l.from_trip = p.trip_id and l.to_trip = p.twin_trip_id)
    or (l.from_trip = p.twin_trip_id and l.to_trip = p.trip_id)
  where p.start_m <= 600 and p.end_m <= 600 and p.minutes_apart <= 20
    and coalesce(l.status, '') <> 'declined' -- a "no" hides you from each other
  order by p.start_m + p.end_m + p.minutes_apart * 30;
$$;

-- "Walk together?" Only for a real match, and at most 5 open requests at a time.
create function public.ask_route_twin(p_my_trip uuid, p_their_trip uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_id uuid;
begin
  if not exists (
    select 1 from public.my_route_twins()
    where trip_id = p_my_trip and twin_trip_id = p_their_trip and link_status is null
  ) then
    raise exception 'Not a Route Twin of your trip';
  end if;
  if (select count(*) from public.twin_links where from_user = auth.uid() and status = 'asked') >= 5 then
    raise exception 'You have 5 requests waiting. Wait for answers first.';
  end if;
  select user_id into v_owner from public.trips where id = p_their_trip;
  insert into public.twin_links (from_user, to_user, from_trip, to_trip)
  values (auth.uid(), v_owner, p_my_trip, p_their_trip)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.answer_route_twin(p_link uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.twin_links
    set status = case when p_accept then 'accepted' else 'declined' end
    where id = p_link and to_user = auth.uid() and status = 'asked';
  if not found then raise exception 'Only the person asked can answer'; end if;
end;
$$;

revoke execute on function public.my_route_twins() from public, anon;
revoke execute on function public.ask_route_twin(uuid, uuid) from public, anon;
revoke execute on function public.answer_route_twin(uuid, boolean) from public, anon;
grant execute on function public.my_route_twins() to authenticated;
grant execute on function public.ask_route_twin(uuid, uuid) to authenticated;
grant execute on function public.answer_route_twin(uuid, boolean) to authenticated;
