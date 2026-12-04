-- Test of the minigames rules (migration 20261208090000_games.sql).
-- Everything runs in one transaction that is ROLLED BACK at the end: nothing is kept.
-- It plays made-up days in Oct 2025 (before the app existed), so real days are not touched.
-- Run: npx supabase db query --remote --yes -f tests/sql/games.test.sql   (no ERROR = all passed)
begin;

do $$
declare
  u uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  outsider uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  bal0 integer;
  r jsonb;
  d date;
  i integer;
begin
  assert u is not null, 'demo user rafi not found';
  select credits into bal0 from public.profiles where id = u;
  -- start from no badges (rafi may have earned some in live tests; all rolled back at the end)
  delete from public.game_badges where user_id = u;

  -- a first win: play points + the first_win badge, streak 1
  r := public.record_game_play(u, 'how-far', '2025-10-01', 8, 10, true, 13, '[1,2,3]');
  assert (r->>'repeat')::boolean = false, 'first play is not a repeat';
  assert (r->>'streak')::int = 1, 'streak 1 after the first win';
  assert r->'new_badges' ? 'first_win', 'first_win badge on the first win';
  assert (select points from public.game_points where user_id = u and day = '2025-10-01' and kind = 'play') = 13,
    'play points stored';

  -- the same game the same day again: a repeat, nothing paid twice
  r := public.record_game_play(u, 'how-far', '2025-10-01', 10, 10, true, 15, '[1]');
  assert (r->>'repeat')::boolean, 'second play of the day is a repeat';
  assert (select count(*) from public.game_plays where user_id = u and game = 'how-far' and day = '2025-10-01') = 1,
    'one scored play per game per day';
  assert (select count(*) from public.game_points where user_id = u and day = '2025-10-01' and kind = 'play') = 1,
    'play points paid once';

  -- a loss does not count as a game day
  r := public.record_game_play(u, 'relay-rush', '2025-10-02', 2, 10, false, 2, '[]');
  assert (r->>'streak')::int = 0, 'a loss alone is no game day';

  -- win on 2..7 Oct: day 3 of the run pays milestone 3 once, day 7 pays 1 credit and milestone 7
  for i in 2..7 loop
    d := date '2025-10-01' + (i - 1);
    r := public.record_game_play(u, 'safe-or-not', d, 10, 10, true, 15, '[]');
    assert (r->>'streak')::int = i, format('streak %s on day %s', i, i);
  end loop;
  assert (select count(*) from public.game_points where user_id = u and kind = 'milestone' and note = 'streak_3'
          and day between '2025-10-01' and '2025-10-31') = 1, 'milestone 3 paid once';
  assert (select count(*) from public.game_points where user_id = u and kind = 'milestone' and note = 'streak_7'
          and day between '2025-10-01' and '2025-10-31') = 1, 'milestone 7 paid once';
  assert (select count(*) from public.credit_ledger where user_id = u and kind = 'game_streak'
          and bonus_day between '2025-10-01' and '2025-10-31') = 1, 'one credit after 7 days';
  assert (select credits from public.profiles where id = u) = bal0 + 1, 'balance +1';

  -- a second win on day 7 (another game) pays no second credit
  r := public.record_game_play(u, 'twin-trails', '2025-10-07', 10, 10, true, 15, '[]');
  assert (r->>'credit')::int = 0, 'no second credit the same day';

  -- days 8..14: the 14th day pays the second credit
  for i in 8..14 loop
    d := date '2025-10-01' + (i - 1);
    r := public.record_game_play(u, 'safe-or-not', d, 10, 10, true, 15, '[]');
  end loop;
  assert (r->>'streak')::int = 14, 'streak 14';
  assert (r->>'credit')::int = 1, 'second credit on day 14';
  assert (select credits from public.profiles where id = u) = bal0 + 2, 'balance +2';

  -- a missed day breaks the run; a new run pays milestone 3 again
  for i in 16..18 loop
    d := date '2025-10-01' + (i - 1);
    r := public.record_game_play(u, 'safe-or-not', d, 10, 10, true, 15, '[]');
  end loop;
  assert (r->>'streak')::int = 3, 'new run after a gap';
  assert (select count(*) from public.game_points where user_id = u and kind = 'milestone' and note = 'streak_3'
          and day between '2025-10-01' and '2025-10-31') = 2, 'milestone 3 again in a new run';

  -- the credit cap: a 7-day run ending 3 days after the last credit pays nothing
  delete from public.game_plays where user_id = u and day between '2025-10-16' and '2025-10-31';
  insert into public.credit_ledger (user_id, amount, kind, note, bonus_day)
    values (u, 1, 'game_streak', 'test', '2025-10-20');
  for i in 17..23 loop
    d := date '2025-10-01' + (i - 1);
    r := public.record_game_play(u, 'how-far', d, 10, 10, true, 15, '[]');
  end loop;
  assert (r->>'streak')::int = 7, 'streak 7 again';
  assert (r->>'credit')::int = 0, 'no credit within 7 days of the last one';

  -- master badge after 5 won days of one game; full house after all six on one day
  assert exists (select 1 from public.game_badges where user_id = u and badge = 'master_safe-or-not'), 'master badge';
  perform public.record_game_play(u, g, '2025-10-30', 10, 10, true, 15, '[]')
    from unnest(array['relay-rush', 'twin-trails', 'spare-dash', 'safe-or-not', 'how-far', 'handshake-beat']) g;
  assert exists (select 1 from public.game_badges where user_id = u and badge = 'full_house'), 'full house badge';

  -- signed-in users can't pay themselves: only the server may call record_game_play
  assert not has_function_privilege('authenticated',
    'public.record_game_play(uuid, text, date, integer, integer, boolean, integer, jsonb)', 'execute'),
    'authenticated cannot call record_game_play';
  assert not has_function_privilege('anon',
    'public.record_game_play(uuid, text, date, integer, integer, boolean, integer, jsonb)', 'execute'),
    'anon cannot call record_game_play';

  -- daily check-in: +2 once a day
  delete from public.game_points where user_id = u and kind = 'visit'
    and day = (now() at time zone 'Asia/Dhaka')::date;
  perform set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
  perform set_config('role', 'authenticated', true);
  assert public.daily_checkin() = 2, 'first visit of the day +2';
  assert public.daily_checkin() = 0, 'second visit the same day +0';
  assert (public.my_game_summary()->>'points_today')::int >= 2, 'summary counts today''s points';

  -- leaderboard: members only
  perform set_config('request.jwt.claims', json_build_object('sub', outsider)::text, true);
  begin
    perform * from public.game_leaderboard(gen_random_uuid());
    raise exception 'leaderboard should refuse a non-member';
  exception when others then
    if sqlerrm = 'leaderboard should refuse a non-member' then raise; end if;
  end;
  perform set_config('role', 'postgres', true);
end $$;

rollback;
