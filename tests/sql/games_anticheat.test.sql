-- Test of the games anti-cheat parts (migration 20261209090000_games_anticheat.sql):
--   game_progress is closed to the app (only the games function, with the service key, uses it), and
--   game_watch_list() shows main admins people with 5+ days in a row of full marks in every scored play
--   (3+ plays a day), and shows nothing to anyone else.
-- One transaction, ROLLED BACK at the end. Made-up days in Sep 2025, before the app existed.
-- Run: npx supabase db query --remote --yes -f tests/sql/games_anticheat.test.sql   (no ERROR = pass)
begin;

do $$
declare
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  as_admin text := json_build_object('sub', mitu, 'email', 'arnob.admin@haatmilao.test')::text;
  as_mitu text := json_build_object('sub', mitu, 'email', 'mitu.demo@haatmilao.test')::text;
  d date;
  n integer;
  denied boolean;
begin
  assert rafi is not null and mitu is not null, 'demo users missing';

  -- Rafi: full marks in 3 games on 5 days in a row (1-5 Sep), then a normal day
  for d in select generate_series('2025-09-01'::date, '2025-09-05', '1 day')::date loop
    insert into public.game_plays (user_id, game, day, score, max_score, won, points)
    values (rafi, 'how-far', d, 10, 10, true, 15), (rafi, 'safe-or-not', d, 10, 10, true, 15),
           (rafi, 'twin-trails', d, 10, 10, true, 15);
  end loop;
  -- Mitu: full marks on 4 days only, and on 3 Sep one play was not perfect
  for d in select generate_series('2025-09-01'::date, '2025-09-05', '1 day')::date loop
    insert into public.game_plays (user_id, game, day, score, max_score, won, points)
    values (mitu, 'how-far', d, case when d = '2025-09-03' then 7 else 10 end, 10, true, 12),
           (mitu, 'safe-or-not', d, 10, 10, true, 15), (mitu, 'twin-trails', d, 10, 10, true, 15);
  end loop;

  perform set_config('role', 'authenticated', true);

  -- a main admin sees Rafi (5 days, last 5 Sep) and not Mitu
  perform set_config('request.jwt.claims', as_admin, true);
  select count(*) into n from public.game_watch_list() w where w.user_id = rafi and w.days = 5 and w.last_day = '2025-09-05';
  assert n = 1, 'admin sees Rafi with a 5-day run';
  select count(*) into n from public.game_watch_list() w where w.user_id = mitu;
  assert n = 0, 'Mitu (one imperfect day) is not on the list';

  -- anyone else sees nothing
  perform set_config('request.jwt.claims', as_mitu, true);
  select count(*) into n from public.game_watch_list();
  assert n = 0, 'a normal member sees an empty watch list';

  -- the app can't read or write game_progress
  denied := false;
  begin
    perform 1 from public.game_progress limit 1;
  exception when insufficient_privilege then denied := true;
  end;
  assert denied, 'game_progress is closed to signed-in users';
end $$;

-- the games function (server key, role service_role) can save progress and see today's plays
reset role;
select set_config('request.jwt.claims', '', true);
do $$
declare rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
begin
  perform set_config('role', 'service_role', true);
  insert into public.game_progress (user_id, game, day, answers) values (rafi, 'how-far', '2025-09-09', '[1.5]');
  update public.game_progress set answers = '[1.5, 2]' where user_id = rafi and day = '2025-09-09';
  perform 1 from public.game_plays where user_id = rafi limit 1;
end $$;

rollback;
