-- A small job queue, and every notification sent to the person's devices through it.
-- jobs: work the Edge Function "worker" does. It is retried after 1, 2, 4, 8 and 16 minutes; after that dead_at is set and
-- the job waits in the admin panel (the "dead-letter queue"). The wake-up call and the timer are in the next migration,
-- because they need pg_net and pg_cron, which only exist on Supabase.

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('push', 'scan')),
  payload jsonb not null default '{}',
  tries integer not null default 0,
  run_after timestamptz not null default now(),
  leased_until timestamptz,
  last_error text,
  dead_at timestamptz,
  created_at timestamptz not null default now()
);
create index jobs_due on public.jobs (run_after) where dead_at is null;
alter table public.jobs enable row level security;
revoke all on public.jobs from anon, authenticated;

-- the worker's password: made here, never in git
create table public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
insert into public.app_secrets values ('worker', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));

create function public.worker_ok(p_secret text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select value = p_secret from public.app_secrets where name = 'worker'), false);
$$;

create function public.take_jobs(p_limit integer) returns setof public.jobs language plpgsql security definer set search_path = '' as $$
begin
  -- a job that stopped the worker itself six times would otherwise come back for ever
  update public.jobs set dead_at = now(), last_error = coalesce(last_error, 'The worker stopped while doing this')
  where dead_at is null and tries >= 6 and leased_until < now();
  return query
  update public.jobs j set tries = j.tries + 1, leased_until = now() + interval '3 minutes'
  where j.id in (
    select x.id from public.jobs x
    where x.dead_at is null and x.run_after <= now() and (x.leased_until is null or x.leased_until < now())
    order by x.run_after limit least(greatest(p_limit, 0), 10) for update skip locked)
  returning j.*;
end $$;

create function public.finish_job(p_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.jobs where id = p_id;
$$;

/* p_payload: what is still to do (a push that reached one of two phones). p_later: not broken, only not ready yet. */
create function public.fail_job(p_id uuid, p_error text, p_payload jsonb default null, p_dead boolean default false) returns void
language sql security definer set search_path = '' as $$
  update public.jobs set last_error = left(p_error, 500), leased_until = null, payload = coalesce(p_payload, payload),
    run_after = now() + make_interval(secs => 60 * power(2, least(tries, 5) - 1) * (1 + random() * 0.4)),
    dead_at = case when p_dead or tries >= 6 then now() end
  where id = p_id;
$$;

create function public.release_jobs(p_ids uuid[]) returns void language sql security definer set search_path = '' as $$
  update public.jobs set leased_until = null, tries = greatest(0, tries - 1) where id = any (p_ids) and leased_until is not null;
$$;

revoke all on function public.worker_ok(text), public.take_jobs(integer), public.finish_job(uuid),
  public.fail_job(uuid, text, jsonb, boolean), public.release_jobs(uuid[]) from public, anon, authenticated;
grant execute on function public.worker_ok(text), public.take_jobs(integer), public.finish_job(uuid),
  public.fail_job(uuid, text, jsonb, boolean), public.release_jobs(uuid[]) to service_role;

-- replaced by the real call in the next migration
create function public.wake_worker() returns void language plpgsql security definer set search_path = '' as $$ begin end $$;
create function public.on_new_job() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.wake_worker();
  return null;
end $$;
create trigger jobs_wake after insert on public.jobs for each statement execute function public.on_new_job();
revoke all on function public.wake_worker(), public.on_new_job() from public, anon, authenticated;
grant execute on function public.wake_worker() to service_role;

create function public.admin_dead_jobs() returns setof public.jobs language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  return query select * from public.jobs where dead_at is not null order by dead_at desc limit 100;
end $$;
create function public.admin_dead_job(p_id uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  if p_action = 'delete' then delete from public.jobs where id = p_id and dead_at is not null;
  elsif p_action = 'retry' then
    update public.jobs set dead_at = null, tries = 0, run_after = now(), leased_until = null where id = p_id and dead_at is not null;
    perform public.wake_worker();
  else raise exception 'Unknown action'; end if;
end $$;
revoke all on function public.admin_dead_jobs(), public.admin_dead_job(uuid, text) from public, anon;
grant execute on function public.admin_dead_jobs(), public.admin_dead_job(uuid, text) to authenticated;

-- ---------- notifications
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('mention', 'everyone', 'tour', 'admin', 'enquiry', 'feed_comment', 'people', 'like', 'share', 'message', 'help', 'job', 'game', 'event_soon', 'call'));
-- who did it: filled in by itself, so a blocked person can be stopped in one place
alter table public.notifications add column actor_id uuid default auth.uid();
create index if not exists notifications_same on public.notifications (user_id, kind, link, created_at desc);

-- what a person switched off for their devices (the list in the app keeps every line)
create table public.notification_off (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  kinds text[] not null default '{}'
);
alter table public.notification_off enable row level security;
revoke all on public.notification_off from anon, authenticated;
grant select on public.notification_off to authenticated;
create policy "I read my switches" on public.notification_off for select to authenticated using (user_id = (select auth.uid()));

/** The switch a kind of notification belongs to. */
create function public.notification_switch(p_kind text) returns text language sql immutable set search_path = '' as $$
  select case p_kind when 'message' then 'chats' when 'call' then 'chats' when 'enquiry' then 'chats' when 'mention' then 'chats' when 'everyone' then 'chats'
    when 'tour' then 'events' when 'event_soon' then 'events' when 'share' then 'posts' else p_kind end;
$$;
create function public.set_notification_off(p_kinds text[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if not coalesce(p_kinds, '{}') <@ array['chats', 'like', 'feed_comment', 'posts', 'people', 'help', 'events', 'job', 'game'] then raise exception 'Unknown kind'; end if;
  insert into public.notification_off (user_id, kinds) values (auth.uid(), coalesce(p_kinds, '{}'))
  on conflict (user_id) do update set kinds = excluded.kinds;
end $$;
revoke all on function public.set_notification_off(text[]) from public, anon;
grant execute on function public.set_notification_off(text[]) to authenticated;

create function public.notifications_blocked() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- news from the admins, and that an event is cancelled, still arrive
  if new.actor_id is not null and new.kind <> 'admin' and new.title not like 'Cancelled:%' and new.title not like 'Tour cancelled:%'
     and public.is_blocked_pair(new.actor_id, new.user_id) then return null; end if;
  return new;
end $$;
create trigger notifications_blocked before insert on public.notifications for each row execute function public.notifications_blocked();

create function public.notifications_push() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.push_subscriptions where user_id = new.user_id)
     and not exists (select 1 from public.notification_off where user_id = new.user_id and public.notification_switch(new.kind) = any (kinds)) then
    insert into public.jobs (kind, payload) values ('push', jsonb_build_object('id', new.id));
  end if;
  return null;
end $$;
create trigger notifications_push after insert on public.notifications for each row execute function public.notifications_push();
revoke all on function public.notifications_blocked(), public.notifications_push() from public, anon, authenticated;

-- ---------- devices
alter table public.push_subscriptions add column lang text not null default 'en' check (lang in ('en', 'bn'));
/** This device belongs to whoever is signed in on it now. */
create function public.save_push_device(p_endpoint text, p_p256dh text, p_auth text, p_lang text default 'en') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, lang)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, case when p_lang = 'bn' then 'bn' else 'en' end)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang, created_at = clock_timestamp();
  delete from public.push_subscriptions where user_id = auth.uid() and endpoint not in
    (select endpoint from public.push_subscriptions where user_id = auth.uid() order by created_at desc, endpoint limit 10);
end $$;
create function public.send_test_push() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if (select count(*) from public.notifications where user_id = auth.uid() and title = 'Notifications work' and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Slow down a little'; end if;
  insert into public.notifications (user_id, kind, title, body, link) values (auth.uid(), 'admin', 'Notifications work', 'This is the test you asked for.', '/settings/notifications');
end $$;
revoke all on function public.save_push_device(text, text, text, text), public.send_test_push() from public, anon;
grant execute on function public.save_push_device(text, text, text, text), public.send_test_push() to authenticated;

-- ---------- new reasons
/** One line per thing and hour: the next one only counts on. "{name} and 3 others reacted to your post." */
create function public.notify_grouped(p_to uuid, p_from uuid, p_kind text, p_title text, p_text text, p_link text, p_others integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text; v_body text;
begin
  if p_to is null or p_from is null or p_to = p_from or public.is_blocked_pair(p_to, p_from) then return; end if;
  v_name := coalesce((select full_name from public.profiles where id = p_from), 'Someone');
  v_body := left(v_name || case when p_others = 1 then ' and 1 other' when p_others > 1 then ' and ' || p_others || ' others' else '' end || p_text, 200);
  update public.notifications set body = v_body, read_at = null
  where id = (select id from public.notifications where user_id = p_to and kind = p_kind and title = p_title and link = p_link
                and created_at > now() - interval '1 hour' order by created_at desc limit 1);
  if not found then
    insert into public.notifications (user_id, kind, title, body, link, actor_id) values (p_to, p_kind, p_title, v_body, p_link, p_from);
  end if;
end $$;
revoke all on function public.notify_grouped(uuid, uuid, text, text, text, text, integer) from public, anon, authenticated;

create or replace function public.on_feed_reaction() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_author uuid; v_story boolean; v_others integer;
begin
  select author_id, is_story into v_author, v_story from public.feed_posts where id = new.post_id;
  select count(*) into v_others from public.feed_reactions where post_id = new.post_id and user_id not in (new.user_id, v_author);
  perform public.notify_grouped(v_author, new.user_id, 'like', 'New reaction',
    case when v_story then ' reacted to your story.' else ' reacted to your post.' end,
    case when v_story then '/' else '/feed/' || new.post_id::text end, v_others);
  return new;
end $$;

-- people who wrote under the same post hear about an answer
create function public.on_feed_comment() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_author uuid := (select author_id from public.feed_posts where id = new.post_id); u uuid;
begin
  for u in select distinct author_id from public.feed_comments
           where post_id = new.post_id and author_id not in (new.author_id, v_author) and created_at > now() - interval '30 days' limit 50 loop
    perform public.notify_grouped(u, new.author_id, 'feed_comment', 'New reply', ' also commented on a post you wrote under.', '/feed/' || new.post_id::text, 0);
  end loop;
  return null;
end $$;
create trigger feed_comment_reply after insert on public.feed_comments for each row execute function public.on_feed_comment();

/** A line for one thing that happened. The same line again within a minute is a double tap. */
create function public.notify_now(p_to uuid, p_from uuid, p_kind text, p_title text, p_text text, p_link text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_body text := left(coalesce((select full_name from public.profiles where id = p_from), 'Someone') || p_text, 200);
begin
  if p_to is null or p_from is null or p_to = p_from then return; end if;
  if exists (select 1 from public.notifications where user_id = p_to and kind = p_kind and link = p_link and title = p_title and body = v_body
             and created_at > now() - interval '1 minute' and created_at < now()) then return; end if;
  insert into public.notifications (user_id, kind, title, body, link, actor_id) values (p_to, p_kind, p_title, v_body, p_link, p_from);
end $$;
revoke all on function public.notify_now(uuid, uuid, text, text, text, text) from public, anon, authenticated;

-- help: somebody takes it, steps back, or it is finished
create function public.on_post_status() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_link text := '/post/' || new.id::text;
begin
  if new.status = 'matched' and old.status = 'open' then
    perform public.notify_now(new.author_id, case when new.type = 'ask' then new.helper_id else new.requester_id end, 'help',
      case when new.type = 'ask' then 'Someone will help you' else 'Someone took your offer' end, ': ' || new.title, v_link);
  elsif new.status = 'open' and old.status = 'matched' then
    perform public.notify_now(new.author_id, case when new.type = 'ask' then old.helper_id else old.requester_id end, 'help',
      case when new.type = 'ask' then 'Your helper stepped back' else 'They stepped back' end, ': ' || new.title, v_link);
  elsif new.status = 'cancelled' and old.status = 'matched' then
    perform public.notify_now(case when old.author_id = old.helper_id then old.requester_id else old.helper_id end, new.author_id, 'help', 'This was cancelled', ': ' || new.title, v_link);
  elsif new.status = 'done' and old.status = 'matched' then
    perform public.notify_now(new.helper_id, new.requester_id, 'help', 'Help finished', ': ' || new.title, v_link);
  end if;
  return null;
end $$;
create trigger posts_notice after update of status on public.posts for each row when (old.status is distinct from new.status) execute function public.on_post_status();

-- jobs and rooms
create function public.on_application() returns trigger language plpgsql security definer set search_path = '' as $$
declare l public.listings; v_link text;
begin
  select * into l from public.listings where id = new.listing_id;
  v_link := case when l.kind = 'to_let' then '/to-let/' else '/opportunities/' end || l.id::text;
  if tg_op = 'INSERT' then
    perform public.notify_now(l.poster_id, new.applicant_id, 'job', case when l.kind = 'to_let' then 'New enquiry' else 'New application' end, ': ' || l.title, v_link);
  elsif new.status in ('shortlisted', 'declined') then
    perform public.notify_now(new.applicant_id, l.poster_id, 'job', case new.status when 'shortlisted' then 'You are on the shortlist' else 'Not this time' end, ': ' || l.title, v_link);
  end if;
  return null;
end $$;
create trigger applications_new after insert on public.applications for each row execute function public.on_application();
create trigger applications_answer after update of status on public.applications for each row when (old.status is distinct from new.status) execute function public.on_application();

-- people
create function public.on_accepted() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_other uuid;
begin
  if tg_table_name = 'handshake_links' then
    v_other := case when new.requested_by = new.a_id then new.b_id else new.a_id end;
    perform public.notify_now(new.requested_by, v_other, 'people', 'Handshake accepted', ' shook hands with you.', '/u/' || v_other::text);
  else
    perform public.notify_now(new.follower_id, new.followee_id, 'people', 'Follow accepted', ' lets you follow them.', '/u/' || new.followee_id::text);
  end if;
  return null;
end $$;
create trigger handshake_accepted after update of status on public.handshake_links for each row when (old.status = 'pending' and new.status = 'accepted') execute function public.on_accepted();
create trigger follow_accepted after update of status on public.follows for each row when (old.status = 'pending' and new.status = 'accepted') execute function public.on_accepted();

-- games: the admins' answer
create function public.on_game_review() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_owner uuid; v_title text; v_ok boolean;
begin
  if tg_table_name = 'hub_games' then
    v_id := new.id; v_owner := new.owner_id; v_title := new.title; v_ok := new.status = 'approved';
  else
    v_id := old.game_id; v_ok := tg_op = 'DELETE';
    select owner_id, title into v_owner, v_title from public.hub_games where id = v_id and status = 'approved';
    if v_owner is null or auth.uid() = v_owner then return null; end if; -- the owner threw the draft away
  end if;
  insert into public.notifications (user_id, kind, title, body, link)
  values (v_owner, 'game', case when v_ok then 'Your game is live' else 'Your game was turned down' end, v_title, '/games/g/' || v_id::text);
  return null;
end $$;
create trigger hub_games_answer after update of status on public.hub_games for each row
  when (old.status is distinct from new.status and new.status in ('approved', 'rejected')) execute function public.on_game_review();
create trigger hub_drafts_no after update of status on public.hub_drafts for each row when (old.status = 'pending' and new.status = 'rejected') execute function public.on_game_review();
create trigger hub_drafts_yes after delete on public.hub_drafts for each row when (old.status = 'pending') execute function public.on_game_review();

-- a call nobody took: the person never opened that chat while it rang
create function public.on_call_ended() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select event_type from public.tours where id = new.tour_id) <> 'direct' then return null; end if;
  delete from public.notifications n using public.tour_members m
  where m.tour_id = new.tour_id and n.user_id = m.user_id and n.kind = 'message' and n.link = '/messages/' || new.tour_id::text and n.body = 'Is calling you';
  insert into public.notifications (user_id, kind, title, body, link, actor_id)
  select m.user_id, 'call', left((select full_name from public.profiles where id = new.author_id), 120), 'Missed call', '/messages/' || new.tour_id::text, new.author_id
  from public.tour_members m
  where m.tour_id = new.tour_id and m.user_id <> new.author_id and m.user_id is distinct from auth.uid() and m.last_read_at < new.created_at;
  return null;
end $$;
create trigger call_missed after update of call_ended_at on public.tour_messages for each row
  when (old.call_ended_at is null and new.call_ended_at is not null and new.tag = 'call') execute function public.on_call_ended();

-- events: a day and an hour before, each once (a moved meeting time counts as new)
create table public.event_reminded (
  tour_id uuid references public.tours (id) on delete cascade, what text not null, at timestamptz not null, primary key (tour_id, what, at));
alter table public.event_reminded enable row level security;
revoke all on public.event_reminded from anon, authenticated;
create function public.event_reminders(p_from_hour integer default 9) returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select t.id, t.title, 'day' as what, 'Tomorrow: ' as say, t.start_date::timestamptz as at from public.tours t
    where t.status = 'planning' and t.event_type <> 'direct' and t.start_date = (now() at time zone 'Asia/Dhaka')::date + 1
      and extract(hour from now() at time zone 'Asia/Dhaka') >= p_from_hour
    union all
    select t.id, t.title, 'hour', 'In 1 hour: ', t.meet_at from public.tours t
    where t.status = 'planning' and t.event_type <> 'direct' and t.meet_at between now() + interval '5 minutes' and now() + interval '1 hour'
  loop
    insert into public.event_reminded values (r.id, r.what, r.at) on conflict do nothing;
    continue when not found;
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    select m.user_id, 'event_soon', left(r.say || r.title, 120), '', '/events/' || r.id::text, null
    from public.tour_members m where m.tour_id = r.id and coalesce(m.rsvp, '') <> 'no';
  end loop;
end $$;
revoke all on function public.event_reminders(integer), public.on_feed_comment(), public.on_post_status(), public.on_application(), public.on_accepted(),
  public.on_game_review(), public.on_call_ended() from public, anon, authenticated;
