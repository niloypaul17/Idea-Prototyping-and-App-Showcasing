-- One streak (owner, 7 Dec 2026): the helping streak and the game streak become one.
-- A streak day = a Dhaka day on which you helped someone (earned credits) OR won a daily game.
-- The rewards keep their size and their rules on what pays them:
--   - help bonus: +1 credit from the 3rd day of the streak, paid only on a day you help (games alone never pay it)
--   - weekly bonus: +2 for helping on 5 days of a week (helping days only, unchanged)
--   - game rewards (milestone points, +1 credit every 7 streak days, at most once in 7 days) are paid when you
--     win a game, now counting the one streak
-- game_streak_at keeps its name (record_game_play calls it) but now returns the one streak.
-- The app shows the same (src/lib/streak.ts). Test: tests/sql/one_streak.test.sql.

-- does p_day count for p_user's streak?
create function public.streak_day(p_user uuid, p_day date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.game_plays where user_id = p_user and day = p_day and won)
      or exists (select 1 from public.credit_ledger
                 where user_id = p_user and kind = 'earn'
                   and (created_at at time zone 'Asia/Dhaka')::date = p_day);
$$;

-- days in a row ending on p_day (0 if p_day doesn't count)
create function public.streak_at(p_user uuid, p_day date)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  n integer := 0;
  d date := p_day;
begin
  while n < 400 and public.streak_day(p_user, d) loop
    n := n + 1;
    d := d - 1;
  end loop;
  return n;
end;
$$;

-- the game streak is now the one streak
create or replace function public.game_streak_at(p_user uuid, p_day date)
returns integer language sql stable security definer set search_path = '' as $$
  select public.streak_at(p_user, p_day);
$$;

create or replace function public.help_bonus(p_user uuid, p_today date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_streak integer := 0;
  v_week date := date_trunc('week', p_today)::date; -- Monday
  v_days integer;
  v_paid integer := 0;
  v_rows integer;
begin
  -- the one streak, counting back from p_today (today is a helping day: this runs when you earn)
  v_streak := public.streak_at(p_user, p_today);

  if v_streak >= 3 then
    insert into public.credit_ledger (user_id, amount, kind, note, bonus_day)
    values (p_user, 1, 'bonus_day', format('Streak bonus: %s days in a row', v_streak), p_today)
    on conflict do nothing; -- already paid today
    get diagnostics v_rows = row_count;
    v_paid := v_paid + v_rows;
  end if;

  select count(distinct (created_at at time zone 'Asia/Dhaka')::date) into v_days
  from public.credit_ledger
  where user_id = p_user and kind = 'earn'
    and (created_at at time zone 'Asia/Dhaka')::date between v_week and p_today;

  if v_days >= 5 then
    insert into public.credit_ledger (user_id, amount, kind, note, bonus_day)
    values (p_user, 2, 'bonus_week', 'Weekly bonus: helped on 5 days this week', v_week)
    on conflict do nothing; -- already paid this week
    get diagnostics v_rows = row_count;
    v_paid := v_paid + 2 * v_rows;
  end if;

  if v_paid > 0 then
    update public.profiles set credits = credits + v_paid where id = p_user;
  end if;
  return v_paid;
end;
$$;

-- Everything the Games page shows about me.
create or replace function public.my_game_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := public.dhaka_today();
  v_streak integer;
begin
  if me is null then
    return null;
  end if;
  v_streak := public.streak_at(me, today);
  if v_streak = 0 then
    v_streak := public.streak_at(me, today - 1); -- nothing yet today: yesterday's run still counts
  end if;
  return jsonb_build_object(
    'today', today,
    'streak', v_streak,
    'won_days', coalesce((select jsonb_agg(distinct day) from public.game_plays
                          where user_id = me and won and day > today - 60), '[]'::jsonb),
    -- days that count for the one streak: a game won or someone helped
    'streak_days', coalesce((select jsonb_agg(distinct d) from (
                      select day as d from public.game_plays where user_id = me and won and day > today - 60
                      union
                      select (created_at at time zone 'Asia/Dhaka')::date from public.credit_ledger
                      where user_id = me and kind = 'earn' and created_at > now() - interval '61 days') x), '[]'::jsonb),
    'points_today', coalesce((select sum(points) from public.game_points where user_id = me and day = today), 0),
    'points_week', coalesce((select sum(points) from public.game_points
                             where user_id = me and day >= date_trunc('week', today)::date), 0),
    'plays_today', coalesce((select jsonb_agg(jsonb_build_object('game', game, 'score', score, 'max', max_score,
                               'won', won, 'points', points))
                             from public.game_plays where user_id = me and day = today), '[]'::jsonb),
    'badges', coalesce((select jsonb_agg(jsonb_build_object('badge', badge, 'earned_at', earned_at)
                          order by earned_at)
                        from public.game_badges where user_id = me), '[]'::jsonb),
    'last_credit_day', (select max(bonus_day) from public.credit_ledger where user_id = me and kind = 'game_streak')
  );
end;
$$;

-- only the database's own functions use these
revoke execute on function public.streak_day(uuid, date) from public, anon, authenticated;
revoke execute on function public.streak_at(uuid, date) from public, anon, authenticated;
