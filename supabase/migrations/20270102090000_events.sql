-- Events: a group is now a tour, a party, a study project or something else ('direct' is for private
-- chats later). The tables keep the name "tours", so the chat, calls, files and keys stay one system.
-- Only adds things: every group that exists today is a 'tour' and works as before.
-- Shabash points stay for tours only, so nobody can earn points with made-up parties.

alter table public.tours
  add column event_type text not null default 'tour'
    check (event_type in ('tour', 'party', 'study', 'other', 'direct')),
  add column budget integer check (budget between 0 and 10000000), -- taka in all, a note only
  alter column destination drop not null,
  alter column start_date drop not null,
  alter column end_date drop not null;
alter table public.tours drop constraint tours_check;
alter table public.tours
  add constraint tours_check check (
    (start_date is null) = (end_date is null)
    and (end_date is null or (end_date >= start_date
      and end_date - start_date <= case when event_type = 'study' then 366 else 30 end))),
  add constraint tours_needs_place_and_dates check (
    event_type <> 'tour' or (destination is not null and start_date is not null));
grant update (budget) on public.tours to authenticated;

alter table public.tour_members
  add column rsvp text check (rsvp in ('going', 'maybe', 'no')),
  add column extra_guests smallint not null default 0 check (extra_guests between 0 and 20),
  add column food_choice text check (char_length(food_choice) <= 40),
  add column position integer; -- my own order of my events

alter table public.tour_items
  add column qty numeric(8, 2) check (qty > 0),            -- food: how much for one person
  add column unit text check (char_length(unit) <= 20),
  add column url text check (url ~* '^https?://' and char_length(url) <= 500),
  add column position integer;                             -- the group's order
alter table public.tour_items drop constraint tour_items_kind_check;
alter table public.tour_items
  add constraint tour_items_kind_check check (kind in ('plan', 'check', 'food', 'task', 'link')),
  add constraint tour_items_link_has_url check (kind <> 'link' or url is not null);
grant insert (qty, unit, url, position), update (qty, unit, url) on public.tour_items to authenticated;

-- ---------- make one ----------
create or replace function public.create_event(
  p_type text, p_title text, p_destination text default null, p_start date default null, p_end date default null,
  p_lat double precision default null, p_lng double precision default null,
  p_meet_at timestamptz default null, p_budget integer default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_today date := (now() at time zone 'Asia/Dhaka')::date;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  if public.is_banned(auth.uid()) then raise exception 'Your account is paused'; end if;
  if p_type is null or p_type not in ('party', 'study', 'other') then raise exception 'Pick what you are planning'; end if;
  if char_length(trim(coalesce(p_title, ''))) not between 3 and 80 then raise exception 'Give it a name of 3 to 80 letters'; end if;
  if p_start < v_today then raise exception 'Pick a start date from today on'; end if;
  if p_type = 'party' and p_start is null then raise exception 'Pick the day of the party'; end if;
  if (p_lat is null) <> (p_lng is null) then raise exception 'Pick a place'; end if;
  if (select count(*) from public.tours where created_by = auth.uid() and event_type = p_type
        and status = 'planning' and (end_date is null or end_date >= v_today)) >= 10 then
    raise exception 'You have 10 of these open already. Delete one first.';
  end if;
  insert into public.tours (created_by, event_type, title, destination, start_date, end_date, dest_lat, dest_lng,
                            meet_at, budget, invite_code)
  values (auth.uid(), p_type, trim(p_title), nullif(trim(p_destination), ''), p_start,
          case when p_start is null then null else coalesce(p_end, p_start) end, p_lat, p_lng, p_meet_at, p_budget,
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)))
  returning id into v_id;
  insert into public.tour_members (tour_id, user_id, role, rsvp) values (v_id, auth.uid(), 'owner', 'going');
  return v_id;
end;
$$;

-- ---------- who is coming ----------
create or replace function public.rsvp_event(p_tour uuid, p_rsvp text, p_guests integer default 0, p_food text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_rsvp is null or p_rsvp not in ('going', 'maybe', 'no') then raise exception 'Say going, maybe or no'; end if;
  if coalesce(p_guests, 0) not between 0 and 20 then raise exception 'You can bring up to 20 guests'; end if;
  update public.tour_members
  set rsvp = p_rsvp, extra_guests = case when p_rsvp = 'no' then 0 else coalesce(p_guests, 0) end,
      food_choice = nullif(left(trim(coalesce(p_food, '')), 40), '')
  where tour_id = p_tour and user_id = auth.uid();
  if not found then raise exception 'You are not in this event'; end if;
end;
$$;

-- ---------- drag to reorder ----------
create or replace function public.reorder_event_items(p_tour uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_tour_member(p_tour) then raise exception 'You are not in this event'; end if;
  if cardinality(p_ids) > 500 then raise exception 'That list is too long'; end if;
  update public.tour_items i set position = o.n
  from unnest(p_ids) with ordinality o(id, n) where i.id = o.id and i.tour_id = p_tour;
end;
$$;

create or replace function public.reorder_tour_checkpoints(p_tour uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.tour_role(p_tour) is null or public.tour_role(p_tour) not in ('owner', 'moderator') then
    raise exception 'Only the admin or a moderator can change this';
  end if;
  if cardinality(p_ids) > 100 then raise exception 'That list is too long'; end if;
  update public.tour_checkpoints c set position = o.n
  from unnest(p_ids) with ordinality o(id, n) where c.id = o.id and c.tour_id = p_tour;
end;
$$;

create or replace function public.reorder_my_events(p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  if cardinality(p_ids) > 200 then raise exception 'That list is too long'; end if;
  update public.tour_members m set position = o.n
  from unnest(p_ids) with ordinality o(id, n) where m.tour_id = o.id and m.user_id = auth.uid();
end;
$$;

revoke execute on function public.create_event(text, text, text, date, date, double precision, double precision, timestamptz, integer),
  public.rsvp_event(uuid, text, integer, text), public.reorder_event_items(uuid, uuid[]),
  public.reorder_tour_checkpoints(uuid, uuid[]), public.reorder_my_events(uuid[]) from public, anon;
grant execute on function public.create_event(text, text, text, date, date, double precision, double precision, timestamptz, integer),
  public.rsvp_event(uuid, text, integer, text), public.reorder_event_items(uuid, uuid[]),
  public.reorder_tour_checkpoints(uuid, uuid[]), public.reorder_my_events(uuid[]) to authenticated;

-- ---------- functions from before that now meet other kinds of groups ----------
-- the invite page says what kind of event it is; a private chat has no invite
drop function public.tour_preview(text);
create function public.tour_preview(p_code text)
returns table (id uuid, title text, destination text, start_date date, end_date date, members integer,
               owner_first_name text, joined boolean, event_type text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.destination, t.start_date, t.end_date,
         (select count(*)::integer from public.tour_members m where m.tour_id = t.id),
         split_part(p.full_name, ' ', 1),
         exists (select 1 from public.tour_members m where m.tour_id = t.id and m.user_id = auth.uid()),
         t.event_type
  from public.tours t left join public.profiles p on p.id = t.created_by
  where t.invite_code = upper(trim(p_code)) and t.event_type <> 'direct' and auth.uid() is not null;
$$;
revoke execute on function public.tour_preview(text) from public, anon;
grant execute on function public.tour_preview(text) to authenticated;

create or replace function public.join_tour(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_tour public.tours;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  select * into v_tour from public.tours where invite_code = upper(trim(p_code)) and event_type <> 'direct';
  if v_tour.id is null then raise exception 'No event has this code'; end if;
  if exists (select 1 from public.tour_members where tour_id = v_tour.id and user_id = auth.uid()) then
    return v_tour.id;
  end if;
  if v_tour.status <> 'planning' or v_tour.end_date < (now() at time zone 'Asia/Dhaka')::date then
    raise exception 'This event is over';
  end if;
  if (select count(*) from public.tour_members where tour_id = v_tour.id) >= 30 then
    raise exception 'This event is full (30 people)';
  end if;
  insert into public.tour_members (tour_id, user_id) values (v_tour.id, auth.uid());
  return v_tour.id;
end;
$$;

-- five open tours at a time, not counting parties and study projects
do $$
declare d text := pg_get_functiondef('public.create_tour(text,text,date,date,text,double precision,double precision,timestamptz)'::regprocedure);
begin
  if position('and status = ''planning'') >= 5' in d) = 0 then raise exception 'create_tour changed, check this migration'; end if;
  execute replace(d, 'and status = ''planning'') >= 5', 'and event_type = ''tour'' and status = ''planning'') >= 5');
  -- points for tours only
  d := pg_get_functiondef('public.confirm_tour_done(uuid)'::regprocedure);
  if position('  if v_today < v_tour.end_date then' in d) = 0 then raise exception 'confirm_tour_done changed, check this migration'; end if;
  execute replace(d, '  if v_today < v_tour.end_date then',
    '  if v_tour.event_type <> ''tour'' then raise exception ''Only tours earn Shabash points''; end if;' || chr(10) || '  if v_today < v_tour.end_date then');
  -- "Tour cancelled" was wrong for a party
  d := pg_get_functiondef('public.cancel_tour(uuid)'::regprocedure);
  d := replace(replace(d, 'Tour cancelled: ', 'Cancelled: '), 'The tour admin cancelled this tour.', 'The admin cancelled this event.');
  execute d;
end;
$$;
