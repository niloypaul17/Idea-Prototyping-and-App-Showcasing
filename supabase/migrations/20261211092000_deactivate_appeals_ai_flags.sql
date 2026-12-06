-- Main admins: deactivate an account (the person can still sign in, sees why, and can write to the
-- admins), reactivate it, or remove it for good (admin-ban Edge Function). Circle and tour roles are
-- kept while an account is deactivated.
-- The AI assistant records misuse (prompt injection, off-topic abuse) in ai_flags for admins to act on.

create table public.account_appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'read')),
  created_at timestamptz not null default now()
);
create index account_appeals_open on public.account_appeals (created_at desc) where status = 'open';
create index account_appeals_user on public.account_appeals (user_id, created_at desc);
alter table public.account_appeals enable row level security;
create policy "I see my appeals; main admins see all" on public.account_appeals
  for select to authenticated using (user_id = (select auth.uid()) or public.is_app_admin());
grant select on public.account_appeals to authenticated;

-- a deactivated person writes to the admins: at most 3 messages a day
create function public.send_appeal(p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare v text := trim(coalesce(p_message, ''));
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if not public.is_banned(auth.uid()) then raise exception 'Your account is active'; end if;
  if char_length(v) < 1 then raise exception 'Write a short message first.'; end if;
  if char_length(v) > 500 then raise exception 'Keep it under 500 characters.'; end if;
  if (select count(*) from public.account_appeals
      where user_id = auth.uid() and created_at > now() - interval '1 day') >= 3 then
    raise exception 'You can send 3 messages a day. The admins will read them.';
  end if;
  insert into public.account_appeals (user_id, message) values (auth.uid(), v);
end;
$$;
revoke execute on function public.send_appeal(text) from public, anon;
grant execute on function public.send_appeal(text) to authenticated;

create function public.admin_appeals()
returns table (id uuid, user_id uuid, full_name text, message text, status text, created_at timestamptz,
               still_deactivated boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  return query
    select a.id, a.user_id, p.full_name, a.message, a.status, a.created_at, public.is_banned(a.user_id)
    from public.account_appeals a join public.profiles p on p.id = a.user_id
    order by (a.status = 'open') desc, a.created_at desc
    limit 100;
end;
$$;
revoke execute on function public.admin_appeals() from public, anon;
grant execute on function public.admin_appeals() to authenticated;

create function public.admin_mark_appeal(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  update public.account_appeals set status = 'read' where id = p_id;
end;
$$;
revoke execute on function public.admin_mark_appeal(uuid) from public, anon;
grant execute on function public.admin_mark_appeal(uuid) to authenticated;

-- ---------- AI misuse flags ----------
create table public.ai_flags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('prompt_injection', 'off_topic', 'abuse', 'flood')),
  excerpt text not null default '' check (char_length(excerpt) <= 300),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now()
);
create index ai_flags_open on public.ai_flags (created_at desc) where status = 'open';
create index ai_flags_user on public.ai_flags (user_id, created_at desc);
alter table public.ai_flags enable row level security;
create policy "Main admins read AI flags" on public.ai_flags
  for select to authenticated using (public.is_app_admin());
grant select on public.ai_flags to authenticated;
grant insert on public.ai_flags to service_role;

create function public.admin_ai_flags()
returns table (id uuid, user_id uuid, full_name text, kind text, excerpt text, status text,
               created_at timestamptz, flags_this_week bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  return query
    select f.id, f.user_id, p.full_name, f.kind, f.excerpt, f.status, f.created_at,
      (select count(*) from public.ai_flags g
        where g.user_id = f.user_id and g.created_at > now() - interval '7 days')
    from public.ai_flags f left join public.profiles p on p.id = f.user_id
    order by (f.status = 'open') desc, f.created_at desc
    limit 100;
end;
$$;
revoke execute on function public.admin_ai_flags() from public, anon;
grant execute on function public.admin_ai_flags() to authenticated;

create function public.admin_handle_ai_flag(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  if p_status not in ('dismissed', 'actioned') then raise exception 'Unknown status'; end if;
  update public.ai_flags set status = p_status where id = p_id;
end;
$$;
revoke execute on function public.admin_handle_ai_flag(uuid, text) from public, anon;
grant execute on function public.admin_handle_ai_flag(uuid, text) to authenticated;

-- the overview counts open appeals and AI flags too
create function public.admin_inbox_counts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'appeals', (select count(*) from public.account_appeals where status = 'open'),
    'ai_flags', (select count(*) from public.ai_flags where status = 'open')
  );
end;
$$;
revoke execute on function public.admin_inbox_counts() from public, anon;
grant execute on function public.admin_inbox_counts() to authenticated;
