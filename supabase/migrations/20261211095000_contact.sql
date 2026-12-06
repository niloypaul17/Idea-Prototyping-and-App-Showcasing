-- The contact form (/contact): anyone, signed in or not, can write to the Haatmilao team.
-- Messages are kept for main admins (Admin panel > Messages). Limits: 3 per email per day and
-- 300 a day in total, so the form can't be used to flood the inbox.

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$' and char_length(email) <= 254),
  topic text not null check (topic in ('question', 'problem', 'idea', 'privacy', 'other')),
  message text not null check (char_length(message) between 10 and 1500),
  user_id uuid references public.profiles (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now()
);
create index contact_messages_open on public.contact_messages (created_at desc) where status = 'open';
create index contact_messages_email on public.contact_messages (email, created_at desc);
alter table public.contact_messages enable row level security;
create policy "Main admins read contact messages" on public.contact_messages
  for select to authenticated using (public.is_app_admin());
grant select on public.contact_messages to authenticated;

create function public.send_contact_message(p_name text, p_email text, p_topic text, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '[<>{}]', '', 'g');
  v_email text := lower(trim(coalesce(p_email, '')));
  v_msg text := regexp_replace(trim(coalesce(p_message, '')), '[<>]', '', 'g');
begin
  if char_length(v_name) < 2 then raise exception 'Write your name.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$' then raise exception 'Write a real email address so we can reply.'; end if;
  if p_topic not in ('question', 'problem', 'idea', 'privacy', 'other') then raise exception 'Pick a topic.'; end if;
  if char_length(v_msg) < 10 then raise exception 'Write a bit more (10 characters or more).'; end if;
  if (select count(*) from public.contact_messages where email = v_email and created_at > now() - interval '1 day') >= 3 then
    raise exception 'You sent 3 messages today. We will reply to those first.';
  end if;
  if (select count(*) from public.contact_messages where created_at > now() - interval '1 day') >= 300 then
    raise exception 'The inbox is full for today. Please email us instead.';
  end if;
  insert into public.contact_messages (name, email, topic, message, user_id)
  values (left(v_name, 60), v_email, p_topic, left(v_msg, 1500), auth.uid());
end;
$$;
revoke execute on function public.send_contact_message(text, text, text, text) from public;
grant execute on function public.send_contact_message(text, text, text, text) to anon, authenticated;

create function public.admin_contact_done(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  update public.contact_messages set status = 'done' where id = p_id;
end;
$$;
revoke execute on function public.admin_contact_done(uuid) from public, anon;
grant execute on function public.admin_contact_done(uuid) to authenticated;

-- Push notifications: the push Edge Function sends each notification once, then stamps it.
alter table public.notifications add column pushed_at timestamptz;
create index notifications_to_push on public.notifications (created_at) where pushed_at is null;
