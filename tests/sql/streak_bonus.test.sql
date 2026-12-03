-- Test of the helping-streak bonus (trigger award_help_bonus -> function help_bonus).
-- Everything runs in one transaction that is ROLLED BACK at the end: nothing is kept.
-- It uses made-up helping days in Nov 2025 (before the app existed), so real days are not touched.
-- Run: npx supabase db query --remote -f tests/sql/streak_bonus.test.sql
begin;

do $$
declare
  u uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  bal0 integer;
  -- one "earned by helping" row on a given day (Dhaka time); the trigger runs for each
  earn text := 'insert into public.credit_ledger (user_id, amount, kind, note, created_at)
                values ($1, 1, ''earn'', ''test'', ($2 || '' 10:00+06'')::timestamptz)';
  bonuses integer;
begin
  assert u is not null, 'demo user rafi not found';
  select credits into bal0 from public.profiles where id = u;

  -- Mon 10 and Tue 11 Nov 2025: two days in a row, no bonus yet
  execute earn using u, '2025-11-10';
  execute earn using u, '2025-11-11';
  select count(*) into bonuses from public.credit_ledger
    where user_id = u and kind in ('bonus_day', 'bonus_week') and bonus_day >= '2025-11-10' and bonus_day < '2025-11-20';
  assert bonuses = 0, 'no bonus before the 3rd day in a row';

  -- Wed 12: 3rd day in a row -> +1; helping twice that day still pays once
  execute earn using u, '2025-11-12';
  execute earn using u, '2025-11-12';
  assert (select count(*) from public.credit_ledger where user_id = u and kind = 'bonus_day' and bonus_day = '2025-11-12') = 1,
    'daily bonus once on day 3';

  -- Thu 13 -> +1; Fri 14 is the 5th helping day of the week -> +1 daily and +2 weekly
  execute earn using u, '2025-11-13';
  execute earn using u, '2025-11-14';
  assert (select count(*) from public.credit_ledger where user_id = u and kind = 'bonus_week' and bonus_day = '2025-11-10') = 1,
    'weekly bonus on the 5th helping day';

  -- Sat 15 -> +1 daily, but the weekly bonus is not paid again
  execute earn using u, '2025-11-15';
  assert (select count(*) from public.credit_ledger where user_id = u and kind = 'bonus_week' and bonus_day = '2025-11-10') = 1,
    'weekly bonus only once a week';

  -- Sun 16 skipped, Mon 17 helped: the streak starts again at 1 -> no bonus
  execute earn using u, '2025-11-17';
  assert (select count(*) from public.credit_ledger where user_id = u and kind = 'bonus_day' and bonus_day = '2025-11-17') = 0,
    'a missed day resets the streak';

  -- paid: 4 daily (12, 13, 14, 15) + 1 weekly (2) = 6 credits
  assert (select credits from public.profiles where id = u) = bal0 + 6, 'balance went up by exactly 6';

  raise notice 'streak bonus: all checks passed';
end $$;

-- visible result (the notice above is not always shown): expect 4 daily + 1 weekly = 5
select count(*) as bonus_rows_made_by_test
from public.credit_ledger
where kind in ('bonus_day', 'bonus_week') and bonus_day between '2025-11-10' and '2025-11-17';

rollback;
