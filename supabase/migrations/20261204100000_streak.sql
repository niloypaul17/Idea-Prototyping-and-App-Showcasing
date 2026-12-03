-- Helping streak bonus credits (to encourage helping regularly).
--   daily:  from the 3rd day in a row of helping, +1 credit that day (once a day)
--   weekly: helping on 5 different days of a week (Monday to Sunday), +2 once that week
-- A "helping day" is a day (Dhaka time) with at least one 'earn' row in the ledger.
-- Paid automatically by a trigger whenever someone earns credits for helping, so users can't
-- trigger it themselves. The app shows the streak with the same rules (src/lib/streak.ts).
-- Test: tests/sql/streak_bonus.test.sql (rolled back, keeps nothing).

-- two new ledger kinds, and the day (or week's Monday) a bonus is for
alter table public.credit_ledger drop constraint credit_ledger_kind_check;
alter table public.credit_ledger add constraint credit_ledger_kind_check
  check (kind in ('welcome', 'hold', 'refund', 'earn', 'bonus_day', 'bonus_week'));
alter table public.credit_ledger add column bonus_day date;

-- one daily bonus per day and one weekly bonus per week, enforced by the database
create unique index credit_ledger_one_bonus on public.credit_ledger (user_id, kind, bonus_day)
  where bonus_day is not null;
create index credit_ledger_user_kind on public.credit_ledger (user_id, kind, created_at);

-- Pays any bonus due to p_user for helping on p_today. Returns the credits paid.
create function public.help_bonus(p_user uuid, p_today date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_streak integer := 0;
  v_day date := p_today;
  v_week date := date_trunc('week', p_today)::date; -- Monday
  v_days integer;
  v_paid integer := 0;
  v_rows integer;
begin
  -- days in a row, counting back from p_today
  while v_streak < 366 and exists (
    select 1 from public.credit_ledger
    where user_id = p_user and kind = 'earn' and (created_at at time zone 'Asia/Dhaka')::date = v_day
  ) loop
    v_streak := v_streak + 1;
    v_day := v_day - 1;
  end loop;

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

create function public.award_help_bonus()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.help_bonus(new.user_id, (new.created_at at time zone 'Asia/Dhaka')::date);
  return null;
end;
$$;

create trigger credit_ledger_help_bonus
  after insert on public.credit_ledger
  for each row when (new.kind = 'earn')
  execute function public.award_help_bonus();

-- only the trigger runs these; users can't call them
revoke execute on function public.help_bonus(uuid, date) from public, anon, authenticated;
revoke execute on function public.award_help_bonus() from public, anon, authenticated;
