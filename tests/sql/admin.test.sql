-- Main admin test (migration 20261206110000_main_admin.sql): overview, people, circles, bans, notice.
-- Setup runs as the database owner; checks run as the normal signed-in role ("authenticated").
-- A main admin is recognised by the email in their sign-in token, so the test sets that claim.
-- One transaction, ROLLED BACK: nothing is kept.
-- Run: npx supabase db query --remote --yes -f tests/sql/admin.test.sql (no output = all passed)
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  as_admin text := json_build_object('sub', mitu, 'email', 'arnob.admin@haatmilao.test')::text;
  as_mitu text := json_build_object('sub', mitu, 'email', 'mitu.demo@haatmilao.test')::text;
  c uuid := (select id from public.circles where code = 'AIUB26');
  busy_circle uuid;
  empty_circle uuid;
  rafi_post uuid;
  busy_post uuid;
  err text;
  overview json;
  person json;
begin
  assert mitu is not null and rafi is not null and arif is not null, 'demo users missing';

  -- setup (owner): Rafi has an open ask, then a main admin bans him; Arif's circle has help in progress
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  rafi_post := public.create_post(c, 'ask', 'study', 'Explain pointers to me', '', null,
    'normal', 1, 15, '', 23.8201, 90.4201);
  perform public.set_ban(rafi, mitu, 'Asked people for cash', true);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  busy_circle := public.create_circle('Busy test circle', 'club');
  busy_post := public.create_post(busy_circle, 'ask', 'campus', 'Hold my bag for a minute', '', null,
    'normal', 1, 15, '', 23.8203, 90.4203);
  update public.posts set status = 'matched' where id = busy_post;
  empty_circle := public.create_circle('Empty test circle', 'club');

  perform set_config('role', 'authenticated', true);

  -- 1. an ordinary member can't use any of it
  perform set_config('request.jwt.claims', as_mitu, true);
  err := '';
  begin overview := public.admin_overview();
  exception when others then err := sqlerrm; end;
  assert err = 'Admins only', 'Mitu is not a main admin: ' || err;
  err := '';
  begin perform * from public.admin_users('');
  exception when others then err := sqlerrm; end;
  assert err = 'Admins only', 'no people list for members: ' || err;
  err := '';
  begin perform public.is_app_admin_user(rafi);
  exception when others then err := sqlerrm; end;
  assert err like 'permission denied%', 'server-only helper: ' || err;

  -- 2. a main admin sees the whole app
  perform set_config('request.jwt.claims', as_admin, true);
  overview := public.admin_overview();
  assert (overview->>'people')::int >= 6, 'people counted';
  assert (overview->>'banned')::int >= 1, 'bans counted';
  assert (select count(*) from public.admin_users('Rafi')) = 1, 'search by name';
  assert (select banned from public.admin_users('Rafi')), 'Rafi shows as banned';
  -- privacy: the people list has no email or credits column
  assert pg_get_function_result('public.admin_users(text, integer)'::regprocedure) not like '%email%',
    'no emails in the people list';
  assert pg_get_function_result('public.admin_users(text, integer)'::regprocedure) not like '%credits%',
    'no balances in the people list';
  person := public.admin_user(rafi);
  assert person->'ban'->>'reason' = 'Asked people for cash', 'ban reason shown';
  assert person::text not like '%@%', 'no email anywhere in a person''s page';
  assert (select count(*) from public.admin_circles() where id = busy_circle) = 1, 'every circle listed';

  -- 3. the notice everyone sees
  perform public.set_app_notice('Maintenance at 10 pm');
  perform set_config('request.jwt.claims', as_mitu, true);
  assert (select count(*) from public.app_notices where active) = 1, 'Mitu reads the notice';

  -- 4. deleting circles
  perform set_config('request.jwt.claims', as_admin, true);
  err := '';
  begin perform public.admin_delete_circle(busy_circle);
  exception when others then err := sqlerrm; end;
  assert err = 'This circle has help in progress', 'busy circle kept: ' || err;
  perform public.admin_delete_circle(empty_circle);
  assert (select count(*) from public.admin_circles() where id = empty_circle) = 0, 'empty circle deleted';

  -- 5. the banned person: open ask closed, can't post or help, and knows why
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert (select status from public.posts where id = rafi_post) = 'cancelled', 'open ask closed';
  assert (public.my_admin_status()->>'banned')::boolean, 'the app knows he is suspended';
  assert (select reason from public.bans where user_id = rafi) = 'Asked people for cash', 'he sees why';
  err := '';
  begin perform public.create_post(c, 'ask', 'study', 'Another ask', '', null,
    'normal', 1, 15, '', 23.8201, 90.4201);
  exception when others then err := sqlerrm; end;
  assert err = 'Your account is suspended', 'no new posts: ' || err;

  -- 6. others don't learn who is banned
  perform set_config('request.jwt.claims', as_mitu, true);
  assert (select count(*) from public.bans) = 0, 'bans are private';
end;
$$;

rollback;
