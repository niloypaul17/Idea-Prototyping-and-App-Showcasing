-- Moderation: report, block, hide, and the circle admin's tools.
-- Design: docs/superpowers/specs/2026-12-04-admin-panels-design.md
--
-- Privacy rules kept here:
--  * a report copies only the reported words (the snapshot); admins never open the chat itself
--  * admin_reports never says who reported; only the reporter sees their own report rows
--  * who blocked whom is visible only to the person who blocked
-- Every admin check is in the database: the app's hidden buttons are not the protection.

-- ============================================================
-- Main admins (the two team members), known by their sign-in email
-- ============================================================

create table public.app_admins (
  email text primary key check (email = lower(email))
);
alter table public.app_admins enable row level security; -- no policies: nobody reads it directly

-- demo accounts for now; the real emails replace them later (planning/STATUS.md)
insert into public.app_admins (email) values
  ('arnob.admin@haatmilao.test'),
  ('niloy.admin@haatmilao.test');

create function public.is_app_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.app_admins where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create function public.is_circle_admin(p_circle uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.circle_members
    where circle_id = p_circle and user_id = auth.uid() and role = 'admin'
  );
$$;

-- may I moderate this circle? (a main admin may moderate every circle)
create function public.can_moderate(p_circle uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_app_admin() or (p_circle is not null and public.is_circle_admin(p_circle));
$$;

-- ============================================================
-- Hidden content: stays visible to its author (and, for a post, the matched partner)
-- ============================================================

alter table public.posts add column hidden_at timestamptz;
alter table public.messages add column hidden_at timestamptz;
alter table public.place_questions add column hidden_at timestamptz;

-- ============================================================
-- Block: for yourself, no admin involved
-- ============================================================

create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
create policy "I see only the people I blocked" on public.blocks
  for select to authenticated using (blocker_id = auth.uid());

-- has either of these two blocked the other? (not callable by users: it would tell who blocked whom)
create function public.blocked_pair(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a)
  );
$$;

-- between me and this person (used by the post rule below)
create function public.is_blocked_between(p_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_other is not null and public.blocked_pair(auth.uid(), p_other);
$$;

create function public.block_user(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if p_user = auth.uid() then raise exception 'You can''t block yourself'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'Person not found';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), p_user)
  on conflict do nothing;
end;
$$;

create function public.unblock_user(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = p_user;
$$;

-- a blocked pair can't be matched (also covers Quick scan and offers)
create function public.posts_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.helper_id is not null and new.helper_id is distinct from old.helper_id
     and public.blocked_pair(coalesce(new.requester_id, new.author_id), new.helper_id) then
    raise exception 'You can''t help this person';
  end if;
  return new;
end;
$$;
create trigger posts_guard before update of helper_id on public.posts
  for each row execute function public.posts_guard();

-- ============================================================
-- Who sees what, now with hidden content and blocks
-- ============================================================

drop policy "Members, partners and nearby helpers see posts" on public.posts;
create policy "Members, partners and nearby helpers see posts" on public.posts
  for select to authenticated using (
    (
      public.is_member(circle_id)
      or auth.uid() in (author_id, requester_id, helper_id)
      or (open_nearby and status = 'open')
    )
    -- hidden by an admin: only the people in that help still see it
    and (hidden_at is null or auth.uid() in (author_id, requester_id, helper_id))
    -- blocked: gone both ways, unless the two are already in a help together
    and (auth.uid() in (author_id, requester_id, helper_id) or not public.is_blocked_between(author_id))
  );

drop policy "Participants read the chat" on public.messages;
create policy "Participants read the chat" on public.messages
  for select to authenticated using (
    public.is_participant(post_id) and (hidden_at is null or sender_id = auth.uid())
  );

drop policy "Circle members see place questions" on public.place_questions;
create policy "Circle members see place questions" on public.place_questions
  for select to authenticated using (
    public.is_member(circle_id) and (hidden_at is null or asked_by = auth.uid())
  );

-- the trip matcher runs as the owner, so it repeats the block rule itself
create or replace function public.posts_on_my_way(p_trip uuid)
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
    and p.hidden_at is null
    and not public.is_blocked_between(p.author_id)
    and f.off_route_m <= 600
  order by 2;
$$;

-- ============================================================
-- Reports
-- ============================================================

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  circle_id uuid references public.circles (id) on delete cascade, -- null: main admins only
  kind text not null check (kind in ('post', 'message', 'listing', 'tour', 'place_question', 'user')),
  target_id uuid not null,
  target_user uuid references public.profiles (id) on delete set null, -- whose content it is
  reason text not null check (reason in ('spam', 'scam', 'harassment', 'unsafe', 'banned_item', 'other')),
  note text not null default '' check (char_length(note) <= 280),
  snapshot text not null default '' check (char_length(snapshot) <= 600), -- the reported words
  status text not null default 'open' check (status in ('open', 'hidden', 'dismissed', 'banned')),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index reports_one_open on public.reports (reporter_id, kind, target_id) where status = 'open';
create index reports_target on public.reports (kind, target_id);
create index reports_circle_open on public.reports (circle_id) where status = 'open';
alter table public.reports enable row level security;
create policy "Reporters see their own reports" on public.reports
  for select to authenticated using (reporter_id = auth.uid());

-- Report something I can see. The circle, the owner and the words are filled in here, from the
-- database, so a report can't point at something the reporter never saw.
create function public.report_content(p_kind text, p_target uuid, p_reason text, p_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_circle uuid;
  v_user uuid;
  v_snap text;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if p_reason is null or p_reason not in ('spam', 'scam', 'harassment', 'unsafe', 'banned_item', 'other') then
    raise exception 'Pick a reason';
  end if;
  if char_length(coalesce(p_note, '')) > 280 then raise exception 'Keep it under 280 characters'; end if;

  case p_kind
    when 'post' then
      select p.circle_id, p.author_id, p.title || case when p.body <> '' then E'\n' || p.body else '' end
      into v_circle, v_user, v_snap
      from public.posts p
      where p.id = p_target and p.hidden_at is null
        and (public.is_member(p.circle_id) or auth.uid() in (p.author_id, p.requester_id, p.helper_id)
             or (p.open_nearby and p.status = 'open'));
    when 'message' then
      select p.circle_id, m.sender_id, case when m.body <> '' then m.body else '(a photo)' end
      into v_circle, v_user, v_snap
      from public.messages m join public.posts p on p.id = m.post_id
      where m.id = p_target and m.hidden_at is null and public.is_participant(m.post_id);
    when 'listing' then
      select null, l.poster_id, l.title || case when l.details <> '' then E'\n' || l.details else '' end
      into v_circle, v_user, v_snap
      from public.listings l
      where l.id = p_target and (l.active or l.poster_id = auth.uid());
    when 'tour' then
      select null, t.created_by, t.title || ' · ' || t.destination
      into v_circle, v_user, v_snap
      from public.tours t
      where t.id = p_target and public.is_tour_member(t.id);
    when 'place_question' then
      select q.circle_id, q.asked_by, q.place_label || ': ' || q.question
      into v_circle, v_user, v_snap
      from public.place_questions q
      where q.id = p_target and q.hidden_at is null and public.is_member(q.circle_id);
    when 'user' then
      select null, pr.id, pr.full_name
      into v_circle, v_user, v_snap
      from public.profiles pr
      where pr.id = p_target;
    else
      raise exception 'Unknown kind';
  end case;

  if not found then raise exception 'You can only report what you can see'; end if;
  if v_user = auth.uid() then raise exception 'You can''t report your own'; end if;
  if exists (
    select 1 from public.reports
    where reporter_id = auth.uid() and kind = p_kind and target_id = p_target and status = 'open'
  ) then
    raise exception 'You already reported this';
  end if;

  insert into public.reports (reporter_id, circle_id, kind, target_id, target_user, reason, note, snapshot)
  values (auth.uid(), v_circle, p_kind, p_target, v_user, p_reason, trim(coalesce(p_note, '')), left(v_snap, 600))
  returning id into v_id;
  return v_id;
end;
$$;

-- The admin's queue: one row per reported thing, never who reported it.
-- A circle admin passes their circle; a main admin may pass null for every report.
create function public.admin_reports(p_circle uuid default null, p_status text default 'open')
returns table (
  kind text, target_id uuid, target_user uuid, target_name text, circle_id uuid, circle_name text,
  reasons text[], notes text[], snapshot text, reports integer, first_at timestamptz, status text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if p_circle is null then
    if not public.is_app_admin() then raise exception 'Admins only'; end if;
  elsif not public.can_moderate(p_circle) then
    raise exception 'Admins only';
  end if;

  return query
  select g.kind, g.target_id, g.target_user, pr.full_name, g.circle_id, c.name,
    g.reasons, g.notes, g.snapshot, g.reports, g.first_at, g.status
  from (
    select r.kind, r.target_id, r.status,
      (array_agg(r.target_user))[1] as target_user,
      (array_agg(r.circle_id))[1] as circle_id,
      array_agg(distinct r.reason) as reasons,
      array_remove(array_agg(r.note order by r.created_at), '') as notes,
      (array_agg(r.snapshot order by r.created_at))[1] as snapshot,
      count(*)::integer as reports,
      min(r.created_at) as first_at
    from public.reports r
    where r.status = p_status and (p_circle is null or r.circle_id = p_circle)
    group by r.kind, r.target_id, r.status
  ) g
  left join public.profiles pr on pr.id = g.target_user
  left join public.circles c on c.id = g.circle_id
  order by g.first_at desc
  limit 200;
end;
$$;

-- Hide the reported thing, or dismiss the reports. Closes every open report on it.
create function public.handle_report(p_kind text, p_target uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_circle uuid;
begin
  if p_action not in ('hide', 'dismiss') then raise exception 'Unknown action'; end if;
  select circle_id into v_circle from public.reports
  where kind = p_kind and target_id = p_target and status = 'open'
  limit 1;
  if not found then raise exception 'Nothing to handle here'; end if;
  if not public.can_moderate(v_circle) then raise exception 'Admins only'; end if;

  if p_action = 'hide' then
    case p_kind
      when 'post' then
        update public.posts
        set hidden_at = now(), status = case when status = 'open' then 'cancelled' else status end
        where id = p_target;
      when 'message' then
        update public.messages set hidden_at = now() where id = p_target;
      when 'place_question' then
        update public.place_questions set hidden_at = now() where id = p_target;
      when 'listing' then
        update public.listings set active = false where id = p_target;
      else
        raise exception 'People and tours can''t be hidden. Dismiss, or ban the person.';
    end case;
  end if;

  update public.reports
  set status = case when p_action = 'hide' then 'hidden' else 'dismissed' end,
    handled_by = auth.uid(), handled_at = now()
  where kind = p_kind and target_id = p_target and status = 'open';
end;
$$;

-- ============================================================
-- Circle admin: members, announcements, numbers
-- ============================================================

create function public.set_member_role(p_circle uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
begin
  if not public.can_moderate(p_circle) then raise exception 'Admins only'; end if;
  if p_role not in ('admin', 'member') then raise exception 'Unknown role'; end if;
  select role into v_role from public.circle_members where circle_id = p_circle and user_id = p_user;
  if not found then raise exception 'Not in this circle'; end if;
  if v_role = 'admin' and p_role = 'member'
     and (select count(*) from public.circle_members where circle_id = p_circle and role = 'admin') = 1 then
    raise exception 'A circle needs at least one admin';
  end if;
  update public.circle_members set role = p_role where circle_id = p_circle and user_id = p_user;
end;
$$;

create function public.remove_member(p_circle uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
begin
  if not public.can_moderate(p_circle) then raise exception 'Admins only'; end if;
  select role into v_role from public.circle_members where circle_id = p_circle and user_id = p_user;
  if not found then raise exception 'Not in this circle'; end if;
  if v_role = 'admin'
     and (select count(*) from public.circle_members where circle_id = p_circle and role = 'admin') = 1 then
    raise exception 'A circle needs at least one admin';
  end if;
  delete from public.circle_members where circle_id = p_circle and user_id = p_user;
end;
$$;

create table public.circle_announcements (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  body text not null check (char_length(body) between 2 and 280),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index circle_announcements_circle on public.circle_announcements (circle_id, created_at desc);
alter table public.circle_announcements enable row level security;
create policy "Members read their circle's announcements" on public.circle_announcements
  for select to authenticated using (public.is_member(circle_id) or public.is_app_admin());

create function public.post_announcement(p_circle uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.can_moderate(p_circle) then raise exception 'Admins only'; end if;
  if char_length(trim(coalesce(p_body, ''))) not between 2 and 280 then
    raise exception 'Write 2 to 280 characters';
  end if;
  insert into public.circle_announcements (circle_id, body, created_by)
  values (p_circle, trim(p_body), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create function public.delete_announcement(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_circle uuid;
begin
  select circle_id into v_circle from public.circle_announcements where id = p_id;
  if not found then raise exception 'Announcement not found'; end if;
  if not public.can_moderate(v_circle) then raise exception 'Admins only'; end if;
  delete from public.circle_announcements where id = p_id;
end;
$$;

-- the circle's numbers (counts only: nothing about any one person)
create function public.circle_stats(p_circle uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_moderate(p_circle) then raise exception 'Admins only'; end if;
  return json_build_object(
    'members', (select count(*) from public.circle_members where circle_id = p_circle),
    'helps_week', (select count(*) from public.posts
      where circle_id = p_circle and status = 'done' and done_at > now() - interval '7 days'),
    'credits_week', (select coalesce(sum(credits), 0) from public.posts
      where circle_id = p_circle and status = 'done' and done_at > now() - interval '7 days'),
    'open_asks', (select count(*) from public.posts
      where circle_id = p_circle and status = 'open' and expires_at > now() and hidden_at is null),
    'open_reports', (select count(distinct (kind, target_id)) from public.reports
      where circle_id = p_circle and status = 'open'),
    'top_categories', (select coalesce(array_agg(category order by n desc), '{}') from (
      select category, count(*) as n from public.posts
      where circle_id = p_circle and created_at > now() - interval '30 days'
      group by category order by n desc limit 3) t)
  );
end;
$$;

-- what the app needs to know about my admin rights (banned: filled in by the main admin migration)
create function public.my_admin_status()
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'app_admin', public.is_app_admin(),
    'circles', coalesce((
      select json_agg(circle_id) from public.circle_members where user_id = auth.uid() and role = 'admin'
    ), '[]'::json),
    'banned', false
  );
$$;

-- ============================================================
-- Grants (new functions are callable by PUBLIC by default: take that away first)
-- ============================================================

revoke all on public.app_admins from anon, authenticated;
grant select on public.blocks, public.reports, public.circle_announcements to authenticated;

revoke execute on function
  public.is_app_admin(), public.is_circle_admin(uuid), public.can_moderate(uuid),
  public.blocked_pair(uuid, uuid), public.is_blocked_between(uuid),
  public.block_user(uuid), public.unblock_user(uuid), public.posts_guard(),
  public.report_content(text, uuid, text, text), public.admin_reports(uuid, text),
  public.handle_report(text, uuid, text), public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid), public.post_announcement(uuid, text),
  public.delete_announcement(uuid), public.circle_stats(uuid), public.my_admin_status()
from public, anon;

grant execute on function
  public.is_app_admin(), public.is_circle_admin(uuid), public.can_moderate(uuid),
  public.is_blocked_between(uuid),
  public.block_user(uuid), public.unblock_user(uuid),
  public.report_content(text, uuid, text, text), public.admin_reports(uuid, text),
  public.handle_report(text, uuid, text), public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid), public.post_announcement(uuid, text),
  public.delete_announcement(uuid), public.circle_stats(uuid), public.my_admin_status()
to authenticated;
