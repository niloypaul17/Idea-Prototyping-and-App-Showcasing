-- Fix from the code review (5 Dec): two answers sent at the same moment could each pay the same streak
-- milestone (and a racing last win could miss the full house badge), because neither saw the other's
-- unsaved row. record_game_play now takes a lock per person first, so a person's plays are stored one by one.
-- Same function as 20261208090000_games.sql otherwise; its grants stay (create or replace keeps them).
create or replace function public.record_game_play(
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
  -- one play at a time per person: answers sent together (e.g. all six at once) wait here, so each one
  -- sees what the others already paid (milestones, full house) instead of paying it again
  perform pg_advisory_xact_lock(hashtext('game_play:' || p_user::text));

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
