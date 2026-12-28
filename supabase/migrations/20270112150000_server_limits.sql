-- How much one person can add in an hour and a day, checked by the database itself (whoever calls it, with or without the app),
-- and nobody whose account is paused adds anything. tests/sql/server_checks.test.sql fails when a new table has no limit.

create or replace function public.at_most() returns trigger language plpgsql security definer set search_path = '' as $$
-- arguments: the column with the person, the most in an hour, the most in a day, the column with the time (created_at)
declare
  me uuid := auth.uid();
  at text := coalesce(tg_argv[3], 'created_at');
  hour integer; day integer;
begin
  -- the server itself (jobs, demo data), or a row the database writes for somebody else
  if me is null or (to_jsonb(new) ->> tg_argv[0])::uuid is distinct from me then return new; end if;
  if public.is_banned(me) then raise exception 'Your account is suspended'; end if;
  execute format('select count(*) filter (where %1$I > now() - interval ''1 hour''), count(*) from %2$s where %3$I = $1 and %1$I > now() - interval ''1 day''', at,
    coalesce(pg_partition_root(tg_relid), tg_relid)::regclass, tg_argv[0]) -- a monthly part: count in the whole table
    into hour, day using me;
  if hour >= tg_argv[1]::integer or day >= tg_argv[2]::integer then raise exception 'That is a lot at once. Try again later.'; end if;
  return new;
end $$;
revoke execute on function public.at_most() from public, anon, authenticated;

do $$
declare t text; who text; h integer; d integer; col text;
begin
  for t, who, h, d, col in values
    ('posts', 'author_id', 20, 60, 'created_at'), ('circles', 'created_by', 5, 10, 'created_at'), ('circle_members', 'user_id', 20, 50, 'joined_at'),
    ('messages', 'sender_id', 300, 2000, 'created_at'), ('listings', 'poster_id', 10, 30, 'created_at'), ('applications', 'applicant_id', 20, 60, 'created_at'),
    ('tours', 'created_by', 20, 50, 'created_at'), ('tour_items', 'created_by', 300, 1000, 'created_at'), ('tour_costs', 'created_by', 100, 500, 'created_at'),
    ('trips', 'user_id', 30, 100, 'created_at'), ('place_questions', 'asked_by', 20, 60, 'created_at'), ('place_answers', 'answered_by', 60, 300, 'created_at'),
    ('blocks', 'blocker_id', 60, 200, 'created_at'), ('reports', 'reporter_id', 20, 60, 'created_at'), ('story_answers', 'user_id', 100, 500, 'created_at'),
    ('ai_requests', 'user_id', 300, 1500, 'created_at'), ('kudos_cards', 'from_user', 30, 100, 'created_at')
  loop
    execute format('create trigger at_most before insert on public.%I for each row execute function public.at_most(%L, %L, %L, %L)', t, who, h, d, col);
    -- so that counting stays quick when the table is big
    if not exists (select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[1] join pg_attribute b on b.attrelid = i.indrelid and b.attnum = i.indkey[0]
      where i.indrelid = ('public.' || t)::regclass and b.attname = who and a.attname = col) then
      execute format('create index %I on public.%I (%I, %I)', t || '_at_most', t, who, col);
    end if;
  end loop;
end $$;

-- These need a person. They refused visitors already; now a visitor cannot even call them.
do $$
declare f regprocedure;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('accept_relay_hop', 'apply_to_listing', 'can_answer_place_question',
    'decline_relay_hop', 'in_place_question_circle', 'is_listing_poster', 'is_relay_party', 'my_open_place_questions', 'my_relay_hops', 'relay_handover_code', 'set_application_status', 'set_relay_destination')
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- The feed reads the newest posts of everybody: without this it sorts the whole table each time (found with 50,000 posts)
create index feed_posts_newest on public.feed_posts (created_at desc) where not is_story;
