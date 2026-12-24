-- Recorded trips on the map of a tour. A person records on their own phone; nothing is here until they press "Share with the
-- group" (the app leaves out the first and last 200 m before it sends). Only people in the tour read them, only the maker
-- adds and deletes. Gone with the tour, with the account, and when the maker leaves the tour.
create table public.tour_trips (
  id uuid primary key default gen_random_uuid(),
  tour_id uuid not null references public.tours (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  started_at timestamptz not null,
  parts jsonb not null,     -- [{"m": "bus", "p": [[lng, lat, seconds from the start], ...]}, ...], at most 500 points
  summary jsonb not null,   -- [{"mode": "bus", "metres": 12000, "seconds": 1800}, ...] of the whole trip
  created_at timestamptz not null default now()
);
create index tour_trips_tour on public.tour_trips (tour_id, started_at desc);
create index tour_trips_user on public.tour_trips (user_id);
alter table public.tour_trips enable row level security;
create policy "Tour members see trips" on public.tour_trips
  for select to authenticated using (public.is_tour_member(tour_id));
create policy "The maker deletes a trip" on public.tour_trips
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.tour_trips from anon, authenticated;
grant select, delete on public.tour_trips to authenticated;

create function public.add_tour_trip(p_tour uuid, p_started timestamptz, p_parts jsonb, p_summary jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid; v_part jsonb; v_pt jsonb; v_points integer := 0;
  v_modes constant text[] := array['walk', 'run', 'cycle', 'rickshaw', 'cng', 'bus', 'car', 'train', 'boat'];
begin
  if not coalesce(public.is_tour_member(p_tour), false) then raise exception 'You are not in this tour'; end if;
  -- one at a time for each tour, so two phones cannot pass the limits together
  perform 1 from public.tours where id = p_tour and event_type = 'tour' for update;
  if not found then raise exception 'Only tours have a trip map'; end if;
  if (select count(*) from public.tour_trips where tour_id = p_tour and user_id = auth.uid()) >= 10 then
    raise exception 'You can share up to 10 trips in a tour. Delete one first';
  end if;
  if (select count(*) from public.tour_trips where tour_id = p_tour) >= 60 then
    raise exception 'This tour already has 60 trips. Delete one first';
  end if;
  if p_started is null or p_started > now() + interval '10 minutes' or p_started < now() - interval '1 year'
     or jsonb_typeof(p_parts) is distinct from 'array' or jsonb_typeof(p_summary) is distinct from 'array'
     or octet_length(p_parts::text) > 40000 or octet_length(p_summary::text) > 2000
     or jsonb_array_length(p_parts) not between 1 and 250 or jsonb_array_length(p_summary) not between 1 and 9 then
    raise exception 'This trip cannot be saved';
  end if;
  for v_part in select * from jsonb_array_elements(p_parts) loop
    if not coalesce(v_part ->> 'm' = any (v_modes), false) or jsonb_typeof(v_part -> 'p') is distinct from 'array'
       or v_part - 'm' - 'p' <> '{}'::jsonb then
      raise exception 'This trip cannot be saved';
    end if;
    for v_pt in select * from jsonb_array_elements(v_part -> 'p') loop
      v_points := v_points + 1;
      if jsonb_typeof(v_pt) <> 'array' or jsonb_array_length(v_pt) <> 3
         or exists (select 1 from jsonb_array_elements(v_pt) n where jsonb_typeof(n) <> 'number') then
        raise exception 'This trip cannot be saved';
      end if;
      if (v_pt ->> 0)::numeric not between -180 and 180 or (v_pt ->> 1)::numeric not between -85 and 85
         or (v_pt ->> 2)::numeric not between 0 and 2600000 then
        raise exception 'This trip cannot be saved';
      end if;
    end loop;
  end loop;
  if v_points not between 2 and 500 then raise exception 'This trip cannot be saved'; end if;
  for v_part in select * from jsonb_array_elements(p_summary) loop
    if not coalesce(v_part ->> 'mode' = any (v_modes), false) or v_part - 'mode' - 'metres' - 'seconds' <> '{}'::jsonb
       or jsonb_typeof(v_part -> 'metres') is distinct from 'number' or jsonb_typeof(v_part -> 'seconds') is distinct from 'number' then
      raise exception 'This trip cannot be saved';
    end if;
    if (v_part ->> 'metres')::numeric not between 0 and 5000000 or (v_part ->> 'seconds')::numeric not between 0 and 2600000 then
      raise exception 'This trip cannot be saved';
    end if;
  end loop;
  insert into public.tour_trips (tour_id, user_id, started_at, parts, summary)
  values (p_tour, auth.uid(), p_started, p_parts, p_summary) returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.add_tour_trip(uuid, timestamptz, jsonb, jsonb) from public, anon;
grant execute on function public.add_tour_trip(uuid, timestamptz, jsonb, jsonb) to authenticated;

-- who leaves a tour (or is removed from it) takes their trips along
create function public.trips_leave_too()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.tour_trips where tour_id = old.tour_id and user_id = old.user_id;
  return old;
end;
$$;
revoke execute on function public.trips_leave_too() from public, anon, authenticated;
create trigger trips_leave_too after delete on public.tour_members
  for each row execute function public.trips_leave_too();
