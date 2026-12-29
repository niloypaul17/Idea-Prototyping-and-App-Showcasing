-- What a signed-in person can add, straight or through a function, has a limit. A new table without one fails here:
-- give it the at_most trigger, or write below why it needs none. ROLLED BACK.
begin;
do $$
declare
  -- one row for each person and thing (a second one changes nothing), or with a limit in its own function, or only for admins
  fine text[] := array[
    -- once for each pair: the key of the table says so
    'chat_prefs', 'event_going', 'feed_reactions', 'follows', 'handshake_links', 'hidden_messages', 'hub_ratings', 'hub_plays', 'hub_reports', 'key_backups', 'notification_off', 'presence', 'private_details',
    'profile_private', 'ratings', 'relay_declines', 'spot_grants', 'story_views', 'tour_invite_keys', 'tour_join_requests', 'tour_keys', 'tour_members', 'twin_links', 'post_locations', 'relay_codes', 'relay_handovers', 'handshakes',
    -- the function counts itself
    'account_appeals', 'application_messages', 'contact_messages', 'device_keys', 'feed_comments', 'feed_posts', 'game_points', 'hub_comments', 'hub_drafts', 'hub_games', 'people_search_counts', 'phone_reveals',
    'post_rechecks', 'push_subscriptions', 'tour_checkins', 'tour_checkpoints', 'tour_messages', 'tour_trips',
    -- only admins, or written by the database for somebody
    'app_notices', 'circle_announcements', 'credit_ledger', 'notifications', 'signup_allowlist', 'trust_strikes', 'trust_vouches'];
  bare text; mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test'); msg text; n integer;
begin
  with written as (
    select distinct m[1] as t from pg_proc p, lateral regexp_matches(p.prosrc, 'insert into public\.(\w+)', 'gi') m
      where p.pronamespace = 'public'::regnamespace and p.provolatile = 'v' and p.prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute')
    union select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and has_any_column_privilege('authenticated', c.oid, 'INSERT'))
  select string_agg(t, ', ') into bare from written
    where t <> all (fine) and not exists (select 1 from pg_trigger g where g.tgrelid = ('public.' || t)::regclass and g.tgname = 'at_most');
  assert bare is null, 'no limit on: ' || bare;

  select string_agg(relname, ', ') into bare from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity;
  assert bare is null, 'no row rules on: ' || bare;
  select string_agg(proname, ', ') into bare from pg_proc where pronamespace = 'public'::regnamespace and prosecdef and not coalesce(array_to_string(proconfig, ',') ~ 'search_path', false);
  assert bare is null, 'no search_path on: ' || bare;
  -- what a visitor without an account may call
  select string_agg(proname, ', ') into bare from pg_proc where pronamespace = 'public'::regnamespace and prorettype <> 'trigger'::regtype and has_function_privilege('anon', oid, 'execute')
    and proname not in ('client_key', 'dhaka_minute', 'dhaka_today', 'hub_link_ok', 'hub_text_ok', 'impact_stats', 'notification_switch', 'send_contact_message');
  assert bare is null, 'open to visitors: ' || bare;

  -- the limit itself
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  begin
    for i in 1..12 loop insert into public.listings (kind, title, field, work_mode) values ('job', 'Shop assistant ' || i, 'other', 'onsite'); n := i; end loop;
    msg := 'no limit';
  exception when raise_exception then msg := sqlerrm; end;
  assert msg = 'That is a lot at once. Try again later.' and n <= 10, format('%s after %s', msg, n);
  -- the AI log: mine only, also through its parts
  insert into public.ai_requests (task, input, input_hash, provider, ok) values ('writer', 'x', 'y', 'none', true);
  assert (select bool_and(user_id = mitu) and count(*) >= 1 from public.ai_requests), 'only my own';
  begin execute 'select 1 from private.ai_requests_rest'; msg := 'open'; exception when insufficient_privilege then msg := 'closed'; end;
  assert msg = 'closed', 'the parts cannot be read past the rules';
  perform set_config('role', 'postgres', true);
  insert into public.ai_requests (user_id, task, input, input_hash, provider, ok, created_at) values (mitu, 'writer', 'old', 'z', 'none', true, '2020-01-01');
  insert into public.bans (user_id, reason) values (mitu, 'test');
  perform set_config('role', 'authenticated', true);
  begin insert into public.trips (from_label, from_lat, from_lng, to_label, to_lat, to_lng, mode, leaves_at) values ('a', 23.8, 90.4, 'b', 23.7, 90.4, 'bus', now()); msg := 'accepted'; exception when others then msg := sqlerrm; end;
  assert msg = 'Your account is suspended', msg;
end $$;
rollback;
