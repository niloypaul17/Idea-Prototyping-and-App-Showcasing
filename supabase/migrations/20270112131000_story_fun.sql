-- More on a story: things can be turned (r), five ways of writing (f), a poll, a question box, a countdown and a drawing.
-- Votes and answers can be given by whoever may see the story; the author sees who gave what, the others only the sums.
create or replace function public.valid_overlays(p jsonb) returns boolean language plpgsql immutable set search_path = '' as $$
declare o jsonb; x jsonb; k text;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 12 then return false; end if;
  if exists (select 1 from jsonb_array_elements(p) e where e ->> 't' in ('poll', 'question', 'countdown', 'pen') group by e ->> 't' having count(*) > 1) then return false; end if;
  for o in select * from jsonb_array_elements(p) loop
    k := coalesce(o ->> 't', '');
    if k not in ('text', 'sticker', 'location', 'people', 'event', 'poll', 'question', 'countdown', 'pen')
       or coalesce(jsonb_typeof(o -> 'x') <> 'number' or jsonb_typeof(o -> 'y') <> 'number' or jsonb_typeof(o -> 's') <> 'number', true) then
      return false;
    end if;
    if (o ->> 'x')::numeric not between 0 and 1 or (o ->> 'y')::numeric not between 0 and 1 or (o ->> 's')::numeric not between 0.5 and 3
       or char_length(coalesce(o ->> 'v', '')) > 100
       or coalesce(o ->> 'c', 'white') not in ('white', 'ink', 'teal', 'coral', 'gold')
       or coalesce(o ->> 'f', 'plain') not in ('plain', 'label', 'outline', 'book', 'typed') then
      return false;
    end if;
    if o ? 'r' then
      if jsonb_typeof(o -> 'r') <> 'number' then return false; end if;
      if (o ->> 'r')::numeric not between -180 and 180 then return false; end if;
    end if;
    if k in ('poll', 'question', 'countdown') and trim(coalesce(o ->> 'v', '')) = '' then return false; end if;
    if k = 'countdown' and coalesce(o ->> 'a', '') !~ '^\d{4}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d$' then return false; end if;
    if k = 'poll' then
      if coalesce(jsonb_typeof(o -> 'o'), '') <> 'array' then return false; end if;
      if jsonb_array_length(o -> 'o') not between 2 and 4 then return false; end if;
      for x in select * from jsonb_array_elements(o -> 'o') loop
        if jsonb_typeof(x) <> 'string' or char_length(trim(x #>> '{}')) not between 1 and 40 then return false; end if;
      end loop;
    end if;
    if k = 'pen' then
      if coalesce(jsonb_typeof(o -> 'p'), '') <> 'array' then return false; end if;
      if jsonb_array_length(o -> 'p') not between 1 and 60 then return false; end if;
      for x in select * from jsonb_array_elements(o -> 'p') loop -- a line: colour, width, and points from 0 to 1000
        if coalesce(x ->> 'c', '') not in ('white', 'ink', 'teal', 'coral', 'gold') or coalesce(x ->> 'w', '') not in ('1', '2', '3')
           or coalesce(x ->> 'd', '') !~ '^(\d{1,3}|1000) (\d{1,3}|1000)( (\d{1,3}|1000) (\d{1,3}|1000))*$' then return false; end if;
      end loop;
    end if;
  end loop;
  return true;
end $$;

create function pg_temp.change(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn::regproc);
begin
  if (length(d) - length(replace(d, p_old, ''))) <> length(p_old) then raise exception '% has changed, check this migration', p_fn; end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.change('public.set_post_extras_base', 'length(e::text) > 4000', 'length(e::text) > 16000'); -- room for a drawing

create table public.story_answers (
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('poll', 'question')),
  choice smallint,
  body text not null default '',
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind));
create index story_answers_user on public.story_answers (user_id);
alter table public.story_answers enable row level security; -- no policy: only through the functions here
revoke all on public.story_answers from anon, authenticated;
grant select, delete on public.story_answers to service_role;

/** What I may know of the answers: the sums once I voted (or it is my story), and whether I answered the question. */
create function public.story_state(p_post uuid, p_extras jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); o jsonb; v_mine smallint; v_own boolean;
begin
  if not jsonb_path_exists(coalesce(p_extras, '{}'), '$.overlays[*] ? (@.t == "poll" || @.t == "question")') then return '{}'; end if;
  select e into o from jsonb_array_elements(p_extras -> 'overlays') e where e ->> 't' = 'poll';
  select choice into v_mine from public.story_answers where post_id = p_post and user_id = me and kind = 'poll';
  v_own := exists (select 1 from public.feed_posts where id = p_post and author_id = me);
  return jsonb_strip_nulls(jsonb_build_object('voted', v_mine,
    'answered', exists (select 1 from public.story_answers where post_id = p_post and user_id = me and kind = 'question'),
    'votes', case when o is not null and (v_own or v_mine is not null) then
      (select jsonb_agg((select count(*) from public.story_answers a where a.post_id = p_post and a.kind = 'poll' and a.choice = n) order by n)
       from generate_series(0, jsonb_array_length(o -> 'o') - 1) n) end));
end $$;
select pg_temp.change('public.post_social', $x$'card', c.card,$x$, $x$'card', c.card, 'story', public.story_state(p_post, p_extras),$x$);

create function public.answer_story(p_id uuid, p_choice integer default null, p_body text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); p public.feed_posts; v_body text := trim(coalesce(p_body, '')); o jsonb; v_kind text := case when p_choice is null then 'question' else 'poll' end;
begin
  if me is null then raise exception 'Please sign in'; end if;
  if public.is_banned(me) then raise exception 'Your account is paused'; end if;
  select * into p from public.feed_posts where id = p_id and is_story and status = 'published' and expires_at > now();
  if p.id is null or not public.can_see_post(p_id) then raise exception 'This story has ended'; end if;
  if p.author_id = me then raise exception 'This is your own story'; end if;
  select e into o from jsonb_array_elements(coalesce(p.extras -> 'overlays', '[]')) e where e ->> 't' = v_kind;
  if o is null then raise exception 'This story has ended'; end if;
  if v_kind = 'poll' then
    if p_choice not between 0 and jsonb_array_length(o -> 'o') - 1 then raise exception 'Pick one of the answers'; end if;
  else
    if char_length(v_body) not between 1 and 200 then raise exception 'Write 1 to 200 characters'; end if;
    if v_body ~* '(https?://|www\.|bit\.ly|t\.me/|wa\.me/)' then raise exception 'Links are not allowed in answers'; end if;
  end if;
  insert into public.story_answers (post_id, user_id, kind, choice, body) values (p_id, me, v_kind, p_choice, case when v_kind = 'question' then v_body else '' end)
  on conflict (post_id, user_id, kind) do nothing;
  if not found then raise exception 'You have already answered'; end if;
  if v_kind = 'question' then
    insert into public.notifications (user_id, kind, title, body, link, actor_id) values (p.author_id, 'feed_comment', 'New answer to your story', left(v_body, 120), '/', me);
  end if;
  return public.story_state(p_id, p.extras);
end $$;

/** For the author: who answered what. */
create function public.story_answers_of(p_id uuid) returns table (user_id uuid, full_name text, avatar text, kind text, choice smallint, body text)
language sql stable security definer set search_path = '' as $$
  select s.user_id, a.full_name, a.avatar, s.kind, s.choice, s.body
  from public.story_answers s join public.profiles a on a.id = s.user_id join public.feed_posts p on p.id = s.post_id
  where s.post_id = p_id and p.author_id = auth.uid() order by s.created_at desc limit 200;
$$;

/** Days in a row with a story (days of Dhaka), up to today or yesterday; and whether today has one. */
create function public.story_streak() returns jsonb language sql stable security definer set search_path = '' as $$
  with d as (select distinct (created_at at time zone 'Asia/Dhaka')::date as day from public.feed_posts
             where author_id = auth.uid() and is_story and published_at is not null and created_at > now() - interval '60 days'),
  t as (select (now() at time zone 'Asia/Dhaka')::date as today),
  r as (select day, day + (row_number() over (order by day desc))::int as run from d) -- the same for days that follow each other
  select jsonb_build_object('today', exists (select 1 from d, t where day = today),
    'days', (select count(*) from r, t where run = (select run from r order by day desc limit 1) and (select max(day) from d) >= today - 1))
$$;
revoke all on function public.story_state(uuid, jsonb), public.answer_story(uuid, integer, text), public.story_answers_of(uuid), public.story_streak() from public, anon, authenticated;
grant execute on function public.answer_story(uuid, integer, text), public.story_answers_of(uuid), public.story_streak() to authenticated;
drop function pg_temp.change(text, text, text);
