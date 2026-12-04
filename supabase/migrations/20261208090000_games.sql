-- Minigames: scored plays, points, badges, the game streak and its capped credit, the weekly leaderboard.
-- Design: docs/superpowers/specs/2026-12-04-minigames-design.md. Test: tests/sql/games.test.sql (rolled back).
--
-- How a play is scored: the app sends only the answer to the `games` Edge Function, which rebuilds the
-- day's puzzle, scores it, and calls record_game_play (service role only). So nobody can post a score.
-- Rules:
--   - one scored play per game per Dhaka day (later plays are practice, never stored)
--   - points: first visit of the day +2; a play 0-10 from its score, +5 for a win (worked out by the function)
--   - game streak = days in a row with at least one WIN (visiting alone never counts)
--   - milestones 3 / 7 / 14 / 30 days: +10 / +25 / +50 / +100 points and a badge, once per streak run
--   - +1 credit when the streak reaches 7, 14, 21 ... days, never within 7 days of the last one

create table public.game_plays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  game text not null check (game in
    ('relay-rush', 'twin-trails', 'spare-dash', 'safe-or-not', 'how-far', 'handshake-beat')),
  day date not null,
  score integer not null check (score >= 0),
  max_score integer not null check (max_score > 0),
  won boolean not null,
  points integer not null check (points between 0 and 15),
  answer jsonb not null default '[]',
  created_at timestamptz not null default now(),
  unique (user_id, game, day)
);
create index game_plays_won_idx on public.game_plays (user_id, day) where won;

create table public.game_points (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('visit', 'play', 'milestone')),
  points integer not null check (points >= 0),
  note text not null default '',
  created_at timestamptz not null default now()
);
create unique index game_points_one_visit on public.game_points (user_id, day) where kind = 'visit';
create index game_points_day_idx on public.game_points (day, user_id);

create table public.game_badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  badge text not null,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge)
);

-- the capped credit is a new kind of ledger row (bonus_day = the day it was paid for)
alter table public.credit_ledger drop constraint credit_ledger_kind_check;
alter table public.credit_ledger add constraint credit_ledger_kind_check
  check (kind in ('welcome', 'hold', 'refund', 'earn', 'bonus_day', 'bonus_week', 'tour', 'game_streak'));

-- everyone reads only their own rows; nobody writes directly (functions below do)
alter table public.game_plays enable row level security;
alter table public.game_points enable row level security;
alter table public.game_badges enable row level security;
create policy "Own game plays" on public.game_plays for select to authenticated using (user_id = auth.uid());
create policy "Own game points" on public.game_points for select to authenticated using (user_id = auth.uid());
create policy "Own game badges" on public.game_badges for select to authenticated using (user_id = auth.uid());
grant select on public.game_plays, public.game_points, public.game_badges to authenticated;

-- today in Dhaka
create function public.dhaka_today()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Dhaka')::date;
$$;

-- days in a row with a win, ending on p_day (0 if p_day has no win)
create function public.game_streak_at(p_user uuid, p_day date)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  n integer := 0;
  d date := p_day;
begin
  while n < 400 and exists (
    select 1 from public.game_plays where user_id = p_user and day = d and won
  ) loop
    n := n + 1;
    d := d - 1;
  end loop;
  return n;
end;
$$;

-- Store one scored play and pay what it earns. Called only by the `games` Edge Function.
-- Returns { repeat, points, streak, new_badges, credit, play }.
create function public.record_game_play(
  p_user uuid, p_game text, p_day date, p_score integer, p_max integer, p_won boolean,
  p_points integer, p_answer jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_play jsonb;
  v_streak integer;
  v_run_start date;
  v_paid integer := 0;
  v_credit integer := 0;
  v_badges text[] := '{}';
  v_badge text;
  m record;
begin
  insert into public.game_plays (user_id, game, day, score, max_score, won, points, answer)
  values (p_user, p_game, p_day, p_score, p_max, p_won, least(greatest(p_points, 0), 15), coalesce(p_answer, '[]'))
  on conflict (user_id, game, day) do nothing
  returning id into v_id;

  if v_id is null then
    -- already played today: hand back the stored play, pay nothing
    select jsonb_build_object('score', score, 'max', max_score, 'won', won, 'points', points) into v_play
    from public.game_plays where user_id = p_user and game = p_game and day = p_day;
    return jsonb_build_object('repeat', true, 'points', 0, 'streak', public.game_streak_at(p_user, p_day),
      'new_badges', '[]'::jsonb, 'credit', 0, 'play', v_play);
  end if;

  v_play := jsonb_build_object('score', p_score, 'max', p_max, 'won', p_won, 'points', least(greatest(p_points, 0), 15));
  insert into public.game_points (user_id, day, kind, points, note)
  values (p_user, p_day, 'play', least(greatest(p_points, 0), 15), p_game);
  v_paid := least(greatest(p_points, 0), 15);
  v_streak := public.game_streak_at(p_user, p_day);

  if p_won then
    v_run_start := p_day - v_streak + 1;

    -- milestones: once per streak run
    for m in select * from (values (3, 10), (7, 25), (14, 50), (30, 100)) as t (days, pts) loop
      if v_streak >= m.days and not exists (
        select 1 from public.game_points
        where user_id = p_user and kind = 'milestone' and note = 'streak_' || m.days and day >= v_run_start
      ) then
        insert into public.game_points (user_id, day, kind, points, note)
        values (p_user, p_day, 'milestone', m.pts, 'streak_' || m.days);
        v_paid := v_paid + m.pts;
      end if;
    end loop;

    -- +1 credit on every 7th day in a row, never within 7 days of the last one
    if v_streak % 7 = 0 and not exists (
      select 1 from public.credit_ledger
      where user_id = p_user and kind = 'game_streak' and bonus_day > p_day - 7 and bonus_day <= p_day
    ) then
      insert into public.credit_ledger (user_id, amount, kind, note, bonus_day)
      values (p_user, 1, 'game_streak', format('Game streak: %s days in a row', v_streak), p_day)
      on conflict do nothing;
      if found then
        update public.profiles set credits = credits + 1 where id = p_user;
        v_credit := 1;
      end if;
    end if;

    -- badges (each once)
    foreach v_badge in array array_remove(array[
      'first_win',
      case when v_streak >= 3 then 'streak_3' end,
      case when v_streak >= 7 then 'streak_7' end,
      case when v_streak >= 14 then 'streak_14' end,
      case when v_streak >= 30 then 'streak_30' end,
      case when (select count(distinct day) from public.game_plays
                 where user_id = p_user and game = p_game and won) >= 5 then 'master_' || p_game end,
      case when (select count(distinct game) from public.game_plays
                 where user_id = p_user and day = p_day and won) = 6 then 'full_house' end
    ], null) loop
      insert into public.game_badges (user_id, badge) values (p_user, v_badge) on conflict do nothing;
      if found then
        v_badges := v_badges || v_badge;
      end if;
    end loop;
  end if;

  return jsonb_build_object('repeat', false, 'points', v_paid, 'streak', v_streak,
    'new_badges', to_jsonb(v_badges), 'credit', v_credit, 'play', v_play);
end;
$$;

-- First visit of the day: +2 points (never touches the streak). Returns the points added (2 or 0).
create function public.daily_checkin()
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    return 0;
  end if;
  insert into public.game_points (user_id, day, kind, points, note)
  values (auth.uid(), public.dhaka_today(), 'visit', 2, 'First visit today')
  on conflict do nothing;
  return case when found then 2 else 0 end;
end;
$$;

-- Everything the Games page shows about me.
create function public.my_game_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := public.dhaka_today();
  v_streak integer;
begin
  if me is null then
    return null;
  end if;
  v_streak := public.game_streak_at(me, today);
  if v_streak = 0 then
    v_streak := public.game_streak_at(me, today - 1); -- not won yet today: yesterday's run still counts
  end if;
  return jsonb_build_object(
    'today', today,
    'streak', v_streak,
    'won_days', coalesce((select jsonb_agg(distinct day) from public.game_plays
                          where user_id = me and won and day > today - 60), '[]'::jsonb),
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

-- This week's points (since Monday, Dhaka) in one circle: top 10 plus me. First names only.
create function public.game_leaderboard(p_circle uuid)
returns table (user_id uuid, first_name text, points integer, place integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_week date := date_trunc('week', public.dhaka_today())::date;
begin
  if not exists (
    select 1 from public.circle_members cm where cm.circle_id = p_circle and cm.user_id = auth.uid()
  ) then
    raise exception 'Only members of this circle can see its leaderboard';
  end if;
  return query
  with totals as (
    select cm.user_id as uid, coalesce(sum(g.points), 0)::integer as pts
    from public.circle_members cm
    left join public.game_points g on g.user_id = cm.user_id and g.day >= v_week
    where cm.circle_id = p_circle
    group by cm.user_id
  ),
  ranked as (
    select t.uid, t.pts, (rank() over (order by t.pts desc))::integer as pl
    from totals t
    where t.pts > 0 or t.uid = auth.uid()
  )
  select r.uid, split_part(p.full_name, ' ', 1), r.pts, r.pl
  from ranked r
  join public.profiles p on p.id = r.uid
  where r.pl <= 10 or r.uid = auth.uid()
  order by r.pl, p.full_name;
end;
$$;

revoke execute on function public.record_game_play(uuid, text, date, integer, integer, boolean, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.record_game_play(uuid, text, date, integer, integer, boolean, integer, jsonb)
  to service_role;
revoke execute on function public.game_streak_at(uuid, date) from public, anon, authenticated;
revoke execute on function public.daily_checkin() from public, anon;
revoke execute on function public.my_game_summary() from public, anon;
revoke execute on function public.game_leaderboard(uuid) from public, anon;
grant execute on function public.daily_checkin(), public.my_game_summary(), public.game_leaderboard(uuid)
  to authenticated;
