-- Tours: plan a trip with friends inside Haatmilao.
-- A tour has a day-by-day plan, a checklist (who brings what), cost notes (who paid what; nobody
-- pays through the app) and a meeting point. Friends join with an invite code.
--
-- Privacy: only members see a tour and everything in it (RLS). You can only join with the code.
--
-- Credits for a completed tour (+2 each), paid here and nowhere else (confirm_tour_done):
--   * the end date has passed (Dhaka), at most 14 days ago;
--   * the tour has 3 or more members and more than half said "we did it";
--   * only members who joined BEFORE the start date and confirmed are paid;
--   * at most one tour reward per person in 30 days, and once per tour (unique index).
-- These stop fake tours made only to farm credits.
-- Test: tests/sql/tours.test.sql (rolled back, keeps nothing).

create table public.tours (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 3 and 80),
  destination text not null check (char_length(destination) between 2 and 80),
  start_date date not null,
  end_date date not null,
  meet_label text check (char_length(meet_label) <= 80),
  meet_lat double precision check (meet_lat between -90 and 90),
  meet_lng double precision check (meet_lng between -180 and 180),
  meet_at timestamptz,
  invite_code text not null unique,
  status text not null default 'planning' check (status in ('planning', 'done')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date <= 30)
);

create table public.tour_members (
  tour_id uuid not null references public.tours (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  confirmed_done boolean not null default false,
  primary key (tour_id, user_id)
);
create index tour_members_user_idx on public.tour_members (user_id);

-- plan items (a day and time) and checklist items (who brings what)
create table public.tour_items (
  id uuid primary key default gen_random_uuid(),
  tour_id uuid not null references public.tours (id) on delete cascade,
  kind text not null check (kind in ('plan', 'check')),
  day date,
  at_time time,
  text text not null check (char_length(text) between 1 and 140),
  assigned_to uuid references public.profiles (id) on delete set null,
  done boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index tour_items_tour_idx on public.tour_items (tour_id);

-- who paid what (notes only)
create table public.tour_costs (
  id uuid primary key default gen_random_uuid(),
  tour_id uuid not null references public.tours (id) on delete cascade,
  paid_by uuid not null references public.profiles (id) on delete cascade,
  amount numeric(10, 2) not null check (amount > 0 and amount <= 1000000),
  note text not null check (char_length(note) between 1 and 80),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index tour_costs_tour_idx on public.tour_costs (tour_id);

-- am I in this tour? (security definer, so policies can use it without looping on tour_members)
create function public.is_tour_member(p_tour uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tour_members where tour_id = p_tour and user_id = auth.uid());
$$;
revoke execute on function public.is_tour_member(uuid) from public, anon;
grant execute on function public.is_tour_member(uuid) to authenticated;

alter table public.tours enable row level security;
alter table public.tour_members enable row level security;
alter table public.tour_items enable row level security;
alter table public.tour_costs enable row level security;

create policy "Members see their tour" on public.tours
  for select to authenticated using (public.is_tour_member(id));
create policy "The owner edits the tour while planning" on public.tours
  for update to authenticated
  using (created_by = auth.uid() and status = 'planning')
  with check (created_by = auth.uid() and status = 'planning');
create policy "The owner deletes the tour while planning" on public.tours
  for delete to authenticated using (created_by = auth.uid() and status = 'planning');

create policy "Members see who is in" on public.tour_members
  for select to authenticated using (public.is_tour_member(tour_id));
create policy "Members can leave" on public.tour_members
  for delete to authenticated using (user_id = auth.uid() and role = 'member');

create policy "Members see the plan" on public.tour_items
  for select to authenticated using (public.is_tour_member(tour_id));
create policy "Members add to the plan" on public.tour_items
  for insert to authenticated
  with check (
    public.is_tour_member(tour_id) and created_by = auth.uid()
    and (assigned_to is null
         or exists (select 1 from public.tour_members m where m.tour_id = tour_items.tour_id and m.user_id = assigned_to))
  );
create policy "Members tick and edit the plan" on public.tour_items
  for update to authenticated
  using (public.is_tour_member(tour_id))
  with check (
    public.is_tour_member(tour_id)
    and (assigned_to is null
         or exists (select 1 from public.tour_members m where m.tour_id = tour_items.tour_id and m.user_id = assigned_to))
  );
create policy "Members remove plan items" on public.tour_items
  for delete to authenticated using (public.is_tour_member(tour_id));

create policy "Members see the costs" on public.tour_costs
  for select to authenticated using (public.is_tour_member(tour_id));
create policy "Members note a cost" on public.tour_costs
  for insert to authenticated
  with check (
    public.is_tour_member(tour_id) and created_by = auth.uid()
    and exists (select 1 from public.tour_members m where m.tour_id = tour_costs.tour_id and m.user_id = paid_by)
  );
create policy "Whoever noted or paid it can remove a cost" on public.tour_costs
  for delete to authenticated using (auth.uid() in (created_by, paid_by));

-- tours are created only through create_tour; only some columns can be edited
grant select, delete on public.tours to authenticated;
grant update (title, destination, start_date, end_date, meet_label, meet_lat, meet_lng, meet_at)
  on public.tours to authenticated;
grant select, delete on public.tour_members to authenticated;
grant select, insert, delete on public.tour_items to authenticated;
grant update (text, day, at_time, assigned_to, done) on public.tour_items to authenticated;
grant select, insert, delete on public.tour_costs to authenticated;

-- dates must stay sensible when someone edits them in the app (maintenance and tests may move them)
create function public.tours_check_dates()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and new.start_date <> old.start_date
     and new.start_date < (now() at time zone 'Asia/Dhaka')::date then
    raise exception 'The start date can''t be in the past';
  end if;
  return new;
end;
$$;
create trigger tours_check_dates before update on public.tours
  for each row execute function public.tours_check_dates();

-- the ledger learns a new kind, and which tour a payment was for
alter table public.credit_ledger drop constraint credit_ledger_kind_check;
alter table public.credit_ledger add constraint credit_ledger_kind_check
  check (kind in ('welcome', 'hold', 'refund', 'earn', 'bonus_day', 'bonus_week', 'tour'));
alter table public.credit_ledger add column tour_id uuid references public.tours (id) on delete set null;
create unique index credit_ledger_one_per_tour on public.credit_ledger (user_id, tour_id)
  where kind = 'tour';

-- Plan a new tour; I become its owner. Returns the tour id.
create function public.create_tour(
  p_title text, p_destination text, p_start date, p_end date,
  p_meet_label text, p_meet_lat double precision, p_meet_lng double precision, p_meet_at timestamptz
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  if p_start < (now() at time zone 'Asia/Dhaka')::date then
    raise exception 'Pick a start date from today on';
  end if;
  if (select count(*) from public.tours where created_by = auth.uid() and status = 'planning') >= 5 then
    raise exception 'You are planning 5 tours already. Finish or delete one first.';
  end if;
  insert into public.tours (created_by, title, destination, start_date, end_date,
                            meet_label, meet_lat, meet_lng, meet_at, invite_code)
  values (auth.uid(), trim(p_title), trim(p_destination), p_start, p_end,
          nullif(trim(p_meet_label), ''), p_meet_lat, p_meet_lng, p_meet_at,
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)))
  returning id into v_id;
  insert into public.tour_members (tour_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
end;
$$;

-- What a code opens, shown before joining (only basic facts, no members' names).
create function public.tour_preview(p_code text)
returns table (id uuid, title text, destination text, start_date date, end_date date,
               members integer, owner_first_name text, joined boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.destination, t.start_date, t.end_date,
         (select count(*)::integer from public.tour_members m where m.tour_id = t.id),
         split_part(p.full_name, ' ', 1),
         exists (select 1 from public.tour_members m where m.tour_id = t.id and m.user_id = auth.uid())
  from public.tours t
  left join public.profiles p on p.id = t.created_by
  where t.invite_code = upper(trim(p_code)) and auth.uid() is not null;
$$;

-- Join with the invite code. Returns the tour id.
create function public.join_tour(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_tour public.tours;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  select * into v_tour from public.tours where invite_code = upper(trim(p_code));
  if v_tour.id is null then raise exception 'No tour has this code'; end if;
  if exists (select 1 from public.tour_members where tour_id = v_tour.id and user_id = auth.uid()) then
    return v_tour.id;
  end if;
  if v_tour.status <> 'planning' or v_tour.end_date < (now() at time zone 'Asia/Dhaka')::date then
    raise exception 'This tour is over';
  end if;
  if (select count(*) from public.tour_members where tour_id = v_tour.id) >= 30 then
    raise exception 'This tour is full (30 people)';
  end if;
  insert into public.tour_members (tour_id, user_id) values (v_tour.id, auth.uid());
  return v_tour.id;
end;
$$;

-- "We did it": I confirm the tour happened. Finishes the tour when most members agree and pays
-- tour credits (rules at the top). Returns {status, confirmed, members, paid_me}.
create function public.confirm_tour_done(p_tour uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_tour public.tours;
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_members integer;
  v_confirmed integer;
  v_paid_me integer := 0;
  m record;
begin
  select * into v_tour from public.tours where id = p_tour for update;
  if v_tour.id is null or not exists (
    select 1 from public.tour_members where tour_id = p_tour and user_id = auth.uid()
  ) then
    raise exception 'Only members can confirm this tour';
  end if;
  if v_today < v_tour.end_date then raise exception 'The tour is not over yet'; end if;
  if v_today > v_tour.end_date + 14 then raise exception 'Confirm within 14 days of the end'; end if;

  update public.tour_members set confirmed_done = true where tour_id = p_tour and user_id = auth.uid();
  select count(*), count(*) filter (where confirmed_done) into v_members, v_confirmed
  from public.tour_members where tour_id = p_tour;

  if v_tour.status = 'planning' and v_members >= 3 and v_confirmed * 2 > v_members then
    update public.tours set status = 'done', completed_at = now() where id = p_tour;
    v_tour.status := 'done';
  end if;

  if v_tour.status = 'done' then
    for m in
      select tm.user_id from public.tour_members tm
      where tm.tour_id = p_tour and tm.confirmed_done
        and (tm.joined_at at time zone 'Asia/Dhaka')::date < v_tour.start_date
        and not exists (
          select 1 from public.credit_ledger l
          where l.user_id = tm.user_id and l.kind = 'tour'
            and (l.tour_id = p_tour or l.created_at > now() - interval '30 days')
        )
    loop
      insert into public.credit_ledger (user_id, amount, kind, note, tour_id)
      values (m.user_id, 2, 'tour', format('Completed tour: %s', v_tour.title), p_tour);
      update public.profiles set credits = credits + 2 where id = m.user_id;
      if m.user_id = auth.uid() then v_paid_me := 2; end if;
    end loop;
  end if;

  return jsonb_build_object('status', v_tour.status, 'confirmed', v_confirmed,
                            'members', v_members, 'paid_me', v_paid_me);
end;
$$;

revoke execute on function public.create_tour(text, text, date, date, text, double precision, double precision, timestamptz) from public, anon;
revoke execute on function public.tour_preview(text) from public, anon;
revoke execute on function public.join_tour(text) from public, anon;
revoke execute on function public.confirm_tour_done(uuid) from public, anon;
grant execute on function public.create_tour(text, text, date, date, text, double precision, double precision, timestamptz) to authenticated;
grant execute on function public.tour_preview(text) to authenticated;
grant execute on function public.join_tour(text) to authenticated;
grant execute on function public.confirm_tour_done(uuid) to authenticated;
