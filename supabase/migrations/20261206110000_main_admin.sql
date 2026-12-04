-- Main admin: the whole app for the two team members (overview, people, circles, bans, a notice).
-- Design: docs/superpowers/specs/2026-12-04-admin-panels-design.md
--
-- Privacy: none of these functions returns an email, a credit balance or ledger, a location, a trip,
-- a chat, gender, a CV or an AI request. People are found by name. Whether someone is banned is
-- known only to them and to the main admins.
-- The ban itself (Supabase Auth) needs the server key, so it happens in the admin-ban Edge Function,
-- which then calls set_ban() here.

-- ============================================================
-- Bans
-- ============================================================

create table public.bans (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 200),
  banned_by uuid references public.profiles (id) on delete set null,
  banned_at timestamptz not null default now()
);
alter table public.bans enable row level security;
create policy "The banned person and main admins see a ban" on public.bans
  for select to authenticated using (user_id = auth.uid() or public.is_app_admin());

create function public.is_banned(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user is not null and exists (select 1 from public.bans where user_id = p_user);
$$;

-- is this account a main admin? (reads auth emails: server only, never callable from the app)
create function public.is_app_admin_user(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u join public.app_admins a on a.email = lower(u.email)
    where u.id = p_user
  );
$$;

-- Called by the admin-ban Edge Function after the Auth ban. Ban: record it, close and hide the
-- person's open posts, close the open reports about them. Unban: remove the record.
create function public.set_ban(p_user uuid, p_by uuid, p_reason text, p_banned boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_banned then
    insert into public.bans (user_id, reason, banned_by)
    values (p_user, left(trim(coalesce(p_reason, '')), 200), p_by)
    on conflict (user_id) do update set reason = excluded.reason, banned_by = excluded.banned_by,
      banned_at = now();
    update public.posts set status = 'cancelled', hidden_at = now()
    where author_id = p_user and status = 'open';
    update public.reports set status = 'banned', handled_by = p_by, handled_at = now()
    where target_user = p_user and status = 'open';
  else
    delete from public.bans where user_id = p_user;
  end if;
end;
$$;

-- A banned person's sign-in can last up to an hour after the ban: refuse their writes meanwhile.
create function public.ban_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_banned(auth.uid()) then raise exception 'Your account is suspended'; end if;
  return new;
end;
$$;
create trigger posts_ban_guard before insert or update of helper_id on public.posts
  for each row execute function public.ban_guard();
create trigger messages_ban_guard before insert on public.messages
  for each row execute function public.ban_guard();

-- now with bans
create or replace function public.my_admin_status()
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'app_admin', public.is_app_admin(),
    'circles', coalesce((
      select json_agg(circle_id) from public.circle_members where user_id = auth.uid() and role = 'admin'
    ), '[]'::json),
    'banned', public.is_banned(auth.uid())
  );
$$;

-- ============================================================
-- A notice everyone sees on Home
-- ============================================================

create table public.app_notices (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(body) between 2 and 280),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  active boolean not null default true
);
alter table public.app_notices enable row level security;
create policy "Everyone signed in reads the notice" on public.app_notices
  for select to authenticated using (active or public.is_app_admin());

-- a new notice replaces the old one; an empty text clears it
create function public.set_app_notice(p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  update public.app_notices set active = false where active;
  if char_length(trim(coalesce(p_body, ''))) = 0 then return null; end if;
  if char_length(trim(p_body)) > 280 then raise exception 'Write at most 280 characters'; end if;
  insert into public.app_notices (body, created_by) values (trim(p_body), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- ============================================================
-- What the main admins see
-- ============================================================

create function public.admin_overview()
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  return json_build_object(
    'people', (select count(*) from public.profiles),
    'circles', (select count(*) from public.circles),
    'open_posts', (select count(*) from public.posts
      where status = 'open' and expires_at > now() and hidden_at is null),
    'helps_done', (select count(*) from public.posts where status = 'done'),
    'credits_moved', (select coalesce(sum(credits), 0) from public.posts where status = 'done'),
    'open_reports', (select count(distinct (kind, target_id)) from public.reports where status = 'open'),
    -- AI calls since midnight in Dhaka (to watch the free daily limit); a count only, no text
    'ai_today', (select count(*) from public.ai_requests
      where created_at >= (date_trunc('day', now() at time zone 'Asia/Dhaka') at time zone 'Asia/Dhaka')),
    'banned', (select count(*) from public.bans)
  );
end;
$$;

-- people, found by name (never by email)
create function public.admin_users(p_search text default '', p_limit integer default 50)
returns table (
  id uuid, full_name text, verified boolean, joined_at timestamptz, circles integer, posts integer,
  helps_given integer, rating numeric, open_reports integer, banned boolean, is_admin boolean
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  return query
  select pr.id, pr.full_name, pr.verified, pr.created_at,
    (select count(*)::integer from public.circle_members m where m.user_id = pr.id),
    (select count(*)::integer from public.posts p where p.author_id = pr.id),
    pr.helps_given,
    case when pr.rating_count > 0 then round(pr.rating_sum::numeric / pr.rating_count, 1) end,
    (select count(distinct (r.kind, r.target_id))::integer from public.reports r
      where r.target_user = pr.id and r.status = 'open'),
    public.is_banned(pr.id),
    public.is_app_admin_user(pr.id)
  from public.profiles pr
  where coalesce(trim(p_search), '') = '' or pr.full_name ilike '%' || trim(p_search) || '%'
  order by 9 desc, pr.full_name
  limit greatest(1, least(coalesce(p_limit, 50), 200));
end;
$$;

-- one person's page: the public profile, their circles and posts, reports about them, their ban
create function public.admin_user(p_user uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'Person not found';
  end if;
  return json_build_object(
    'profile', (select json_build_object(
        'id', pr.id, 'full_name', pr.full_name, 'bio', pr.bio, 'skills', pr.skills,
        'verified', pr.verified, 'helps_given', pr.helps_given,
        'rating', case when pr.rating_count > 0 then round(pr.rating_sum::numeric / pr.rating_count, 1) end,
        'joined_at', pr.created_at, 'is_admin', public.is_app_admin_user(pr.id))
      from public.profiles pr where pr.id = p_user),
    'circles', coalesce((select json_agg(json_build_object('id', c.id, 'name', c.name, 'role', m.role)
        order by c.name)
      from public.circle_members m join public.circles c on c.id = m.circle_id
      where m.user_id = p_user), '[]'::json),
    'posts', coalesce((select json_agg(json_build_object('id', p.id, 'title', p.title, 'status', p.status,
        'created_at', p.created_at, 'hidden', p.hidden_at is not null) order by p.created_at desc)
      from (select * from public.posts where author_id = p_user order by created_at desc limit 30) p),
      '[]'::json),
    'reports', coalesce((select json_agg(json_build_object('kind', r.kind, 'reason', r.reason,
        'note', r.note, 'snapshot', r.snapshot, 'status', r.status, 'created_at', r.created_at)
        order by r.created_at desc)
      from public.reports r where r.target_user = p_user), '[]'::json),
    'ban', (select json_build_object('reason', b.reason, 'banned_at', b.banned_at)
      from public.bans b where b.user_id = p_user)
  );
end;
$$;

create function public.admin_circles()
returns table (
  id uuid, name text, kind text, members integer, admins text[], posts integer,
  open_reports integer, created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  return query
  select c.id, c.name, c.kind,
    (select count(*)::integer from public.circle_members m where m.circle_id = c.id),
    coalesce((select array_agg(pr.full_name order by pr.full_name)
      from public.circle_members m join public.profiles pr on pr.id = m.user_id
      where m.circle_id = c.id and m.role = 'admin'), '{}'),
    (select count(*)::integer from public.posts p where p.circle_id = c.id),
    (select count(distinct (r.kind, r.target_id))::integer from public.reports r
      where r.circle_id = c.id and r.status = 'open'),
    c.created_at
  from public.circles c
  order by c.created_at;
end;
$$;

create function public.admin_delete_circle(p_circle uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  if exists (select 1 from public.posts where circle_id = p_circle and status = 'matched') then
    raise exception 'This circle has help in progress';
  end if;
  delete from public.circles where id = p_circle;
  if not found then raise exception 'Circle not found'; end if;
end;
$$;

-- ============================================================
-- Grants (new functions are callable by PUBLIC by default: take that away first)
-- ============================================================

grant select on public.bans, public.app_notices to authenticated;

revoke execute on function
  public.is_banned(uuid), public.is_app_admin_user(uuid),
  public.set_ban(uuid, uuid, text, boolean), public.ban_guard(),
  public.my_admin_status(), public.set_app_notice(text), public.admin_overview(),
  public.admin_users(text, integer), public.admin_user(uuid), public.admin_circles(),
  public.admin_delete_circle(uuid)
from public, anon, authenticated;

grant execute on function
  public.my_admin_status(), public.set_app_notice(text), public.admin_overview(),
  public.admin_users(text, integer), public.admin_user(uuid), public.admin_circles(),
  public.admin_delete_circle(uuid)
to authenticated;

-- the admin-ban Edge Function (server key) checks and records bans; it also needs is_app_admin to
-- check the caller with the caller's own token (already granted to authenticated)
grant execute on function public.set_ban(uuid, uuid, text, boolean), public.is_app_admin_user(uuid)
  to service_role;
