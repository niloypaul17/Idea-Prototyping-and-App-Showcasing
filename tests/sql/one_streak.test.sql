-- Test of the one streak (migration 20261210090000_one_streak.sql): a streak day is a Dhaka day on which
-- you helped (earned credits) or won a daily game.
--   - game wins count toward the helping bonus streak, but the +1 is paid only when you help
--   - help days count toward the game streak (game_streak_at)
-- One transaction, ROLLED BACK at the end. Made-up days in Sep 2025, before the app existed.
-- Run: npx supabase db query --remote --yes -f tests/sql/one_streak.test.sql   (no ERROR = pass)
begin;

do $$
declare
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
begin
  assert rafi is not null and mitu is not null, 'demo users missing';

  -- Rafi: won a game on 15 and 16 Sep, helped on 17 Sep -> 3 days in a row -> +1 on 17 Sep
  insert into public.game_plays (user_id, game, day, score, max_score, won, points)
  values (rafi, 'how-far', '2025-09-15', 8, 10, true, 10), (rafi, 'how-far', '2025-09-16', 8, 10, true, 10);
  insert into public.credit_ledger (user_id, amount, kind, note, created_at)
  values (rafi, 1, 'earn', 'test', '2025-09-17 10:00+06');
  assert (select count(*) from public.credit_ledger
          where user_id = rafi and kind = 'bonus_day' and bonus_day = '2025-09-17') = 1,
    'games + a help make a 3-day streak that pays the daily bonus on the help day';
  assert public.game_streak_at(rafi, '2025-09-17') = 3, 'the help day counts in the game streak too';

  -- Mitu: won games on 15, 16, 17 Sep and never helped -> streak 3, but no helping bonus
  insert into public.game_plays (user_id, game, day, score, max_score, won, points)
  values (mitu, 'how-far', '2025-09-15', 8, 10, true, 10), (mitu, 'how-far', '2025-09-16', 8, 10, true, 10),
         (mitu, 'how-far', '2025-09-17', 8, 10, true, 10);
  assert public.game_streak_at(mitu, '2025-09-17') = 3, 'games alone keep the streak';
  assert (select count(*) from public.credit_ledger
          where user_id = mitu and kind = 'bonus_day' and bonus_day between '2025-09-15' and '2025-09-17') = 0,
    'games alone never pay the helping bonus';

  -- a day with nothing breaks it
  assert public.game_streak_at(mitu, '2025-09-18') = 0, 'no help and no win today = 0';
end $$;

rollback;
