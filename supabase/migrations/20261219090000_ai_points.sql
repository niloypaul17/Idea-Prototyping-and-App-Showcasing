-- Shabash points are set by Haatmilao AI and the server, never typed by the asker.
--  1. The AI writer's minutes estimate is logged by the server (by_server, a user can't forge it).
--  2. A new request gets minutes = the AI estimate (at most 1.5x of it; 30 min when no AI estimate), and
--     points = 1 per 15 minutes, 1 to 8. Whatever the app sends for credits is ignored.
--  3. The points of an open/matched request can't be edited afterwards.
--  4. At the QR handshake, points are capped per pair (8 a week) and per helper (16 a day), so two friends
--     can't trade points. The help still counts for trust, ratings and Shabash cards.

alter table public.ai_requests add column by_server boolean not null default false;

create function public.ai_requests_mark() returns trigger language plpgsql as $$
begin
  new.by_server := coalesce(auth.role(), '') = 'service_role';
  return new;
end;
$$;
create trigger ai_requests_mark before insert on public.ai_requests
  for each row execute function public.ai_requests_mark();

create function public.posts_points() returns trigger
language plpgsql security definer set search_path = '' as $$
declare est integer; cap integer;
begin
  if tg_op = 'INSERT' then
    select (result ->> 'minutes')::integer into est
    from public.ai_requests
    where user_id = new.author_id and task = 'writer' and ok and by_server
      and created_at > now() - interval '60 minutes' and result ? 'minutes'
    order by created_at desc limit 1;
    cap := case when est is null then 30 else least(240, ceil(est * 1.5)::integer) end;
    new.minutes := greatest(5, least(new.minutes, cap));
    new.credits := least(8, greatest(1, ceil(new.minutes / 15.0)::integer));
  else
    new.minutes := old.minutes;
    new.credits := old.credits;
  end if;
  return new;
end;
$$;
create trigger posts_points before insert or update on public.posts
  for each row execute function public.posts_points();

create or replace function public.confirm_handshake(p_post uuid, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  h public.handshakes;
  pair_week integer; helper_day integer; award integer;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null or v.status <> 'matched' or v.requester_id is distinct from auth.uid() then
    raise exception 'Only the person who got help can scan this code';
  end if;
  select * into h from public.handshakes where post_id = p_post;
  if h.post_id is null or h.used_at is not null or h.expires_at < now() then
    raise exception 'This code has expired. Ask your helper to show a new one';
  end if;
  if h.code <> trim(p_code) then raise exception 'That code doesn''t match'; end if;

  update public.handshakes set used_at = now() where post_id = p_post;
  update public.posts set status = 'done', done_at = now() where id = p_post;

  select coalesce(sum(l.amount), 0) into pair_week
  from public.credit_ledger l join public.posts p on p.id = l.post_id
  where l.kind = 'earn' and l.user_id = v.helper_id and p.requester_id = v.requester_id
    and l.created_at > now() - interval '7 days';
  select coalesce(sum(amount), 0) into helper_day
  from public.credit_ledger
  where kind = 'earn' and user_id = v.helper_id and created_at > now() - interval '1 day';
  award := greatest(0, least(v.credits, 8 - pair_week, 16 - helper_day));

  update public.profiles
    set credits = credits + award, helps_given = helps_given + 1
    where id = v.helper_id;
  if award > 0 then
    insert into public.credit_ledger (user_id, post_id, amount, kind, note)
    values (v.helper_id, v.id, award, 'earn', 'Earned with a QR handshake');
  end if;
end;
$$;
