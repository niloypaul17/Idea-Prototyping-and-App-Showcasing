-- Games anti-cheat (owner, 6 Dec: options 1, 2, 4 and 5). Plan: planning/plans/2026-12-06-security-design-anticheat.md
--
-- 1. game_progress: the `games` Edge Function saves each answer here BEFORE it shows that round's
--    answer (Safe or Not?, How Far?), so an answer can't be changed after the reveal, and the score uses
--    the saved answers. For Handshake Beat it keeps when a scored play started, so a play sent back faster
--    than the song lasts is refused. Only the function (service key) touches it: no grants, no policies.
-- 2. game_watch_list(): for main admins, people with 5+ days in a row where every scored play that day
--    (3 or more plays) got full marks. A list to look at, not proof: admins decide whether to ban.
-- 3. The credit cap (one game credit per 7 days) is unchanged.

create table public.game_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  game text not null check (game in
    ('relay-rush', 'twin-trails', 'spare-dash', 'safe-or-not', 'how-far', 'handshake-beat')),
  day date not null,
  answers jsonb not null default '[]',
  started_at timestamptz,
  primary key (user_id, game, day)
);
alter table public.game_progress enable row level security;
revoke all on public.game_progress from anon, authenticated;

create function public.game_watch_list()
returns table (user_id uuid, full_name text, days integer, last_day date)
language sql stable security definer set search_path = '' as $$
  with perfect as (            -- days where all of a person's scored plays (3+) were full marks
    select gp.user_id, gp.day
    from public.game_plays gp
    group by gp.user_id, gp.day
    having count(*) >= 3 and bool_and(gp.score = gp.max_score)
  ), runs as (                 -- consecutive days share the same (day - row number)
    select p.user_id, p.day,
           p.day - (row_number() over (partition by p.user_id order by p.day))::integer as run
    from perfect p
  )
  select r.user_id, pr.full_name, count(*)::integer, max(r.day)
  from runs r
  join public.profiles pr on pr.id = r.user_id
  where public.is_app_admin()  -- everyone else gets an empty list
  group by r.user_id, pr.full_name, r.run
  having count(*) >= 5
  order by max(r.day) desc, count(*) desc
  limit 100;
$$;
revoke all on function public.game_watch_list() from public, anon;
grant execute on function public.game_watch_list() to authenticated;
