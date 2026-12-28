-- Share what you made, and private events (Release 5, owner 27 Dec).
-- tours.entry says who may come in: 'open' (a tap on the button in a post joins at once), 'private' (every way in asks the
-- admin first), 'old' (events from before: a code joins, a post asks). Before approval people see only the name, the type,
-- the date and the admin's first name.

alter table public.tours add column entry text not null default 'old' check (entry in ('old', 'open', 'private')),
  add column circle_id uuid references public.circles (id) on delete set null; -- an open event may be shown in this community
create index tours_circle_id on public.tours (circle_id) where circle_id is not null;

alter table public.tour_join_requests
  add column status text not null default 'asked' check (status in ('asked', 'declined', 'withdrawn')),
  add column declines integer not null default 0,
  add column declined_at timestamptz;

create function public.set_event_entry(p_tour uuid, p_entry text, p_circle uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_entry is null or p_entry not in ('open', 'private') then raise exception 'Choose Open or Private'; end if;
  if p_circle is not null and not public.is_member(p_circle) then raise exception 'You are not in this community'; end if;
  update public.tours set entry = p_entry, circle_id = case when p_entry = 'open' then p_circle end
  where id = p_tour and event_type <> 'direct' and public.tour_role(id) = 'owner';
  if not found then raise exception 'Only the admin can change this'; end if;
end $$;

/** Puts me in, or asks for me. The one place that decides. */
create function public.enter_event(p_tour uuid, p_ask boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v public.tours; q public.tour_join_requests;
begin
  if me is null then raise exception 'Please sign in'; end if;
  if public.is_banned(me) then raise exception 'Your account is paused'; end if;
  select * into v from public.tours where id = p_tour for update; -- two people cannot take the last place at once
  if exists (select 1 from public.tour_members where tour_id = v.id and user_id = me) then return 'joined'; end if;
  if v.status <> 'planning' or v.end_date < (now() at time zone 'Asia/Dhaka')::date then raise exception 'This event is over'; end if;
  if (select count(*) from public.tour_members where tour_id = v.id) >= 30 then raise exception 'This event is full (30 people)'; end if;
  select * into q from public.tour_join_requests where tour_id = v.id and user_id = me;
  if q.declines >= 3 then raise exception 'The admin said no three times. You cannot ask again.'; end if;
  if q.declined_at > now() - interval '24 hours' then raise exception 'The admin said no. You can ask again after 24 hours.'; end if;
  if not p_ask then
    delete from public.tour_join_requests where tour_id = v.id and user_id = me;
    insert into public.tour_members (tour_id, user_id) values (v.id, me);
    return 'joined';
  end if;
  if q.status = 'asked' then return 'asked'; end if;
  if (select count(*) from public.tour_join_requests where user_id = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Slow down a little';
  end if;
  insert into public.tour_join_requests (tour_id, user_id) values (v.id, me)
  on conflict (tour_id, user_id) do update set status = 'asked', created_at = now();
  if q.created_at is null or q.created_at < now() - interval '1 hour' then -- asking and taking it back does not ring again
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    select m.user_id, 'tour', 'Join request', left((select full_name from public.profiles where id = me) || ' wants to join ' || v.title || '.', 200), '/tours/' || v.id, me
    from public.tour_members m where m.tour_id = v.id and m.role in ('owner', 'moderator');
  end if;
  return 'asked';
end $$;

/** From an invite code, from a post or story I may see, or from the list of my community. */
create function public.join_event(p_code text default null, p_post uuid default null, p_tour uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.tours; v_ask boolean;
begin
  if p_code is not null then
    select * into v from public.tours where invite_code = upper(trim(p_code)) and event_type <> 'direct';
    if v.id is null then raise exception 'No event has this code'; end if;
    v_ask := v.entry = 'private';
  elsif p_post is not null then
    if not public.can_see_post(p_post) then raise exception 'Post not found'; end if;
    select t.* into v from public.feed_posts f join public.tours t on t.id::text = f.extras -> 'event' ->> 'ref'
    where f.id = p_post and f.status = 'published' and f.extras -> 'event' ->> 'kind' = 'tour' and t.event_type <> 'direct';
    if v.id is null then raise exception 'This event is over'; end if;
    v_ask := v.entry <> 'open';
  else
    select * into v from public.tours where id = p_tour and entry = 'open' and circle_id is not null and public.is_member(circle_id);
    if v.id is null then raise exception 'This event is over'; end if;
    v_ask := false;
  end if;
  return jsonb_build_object('state', public.enter_event(v.id, v_ask), 'id', v.id);
end $$;

-- the two old ways in, for copies of the app that are still open
create or replace function public.join_tour(p_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.tours;
begin
  select * into v from public.tours where invite_code = upper(trim(p_code)) and event_type <> 'direct';
  if v.id is null then raise exception 'No event has this code'; end if;
  if v.entry = 'private' and not public.is_tour_member(v.id) then raise exception 'This event is private. Close the app, open the link again and ask to join.'; end if;
  perform public.enter_event(v.id, false);
  return v.id;
end $$;
create or replace function public.request_tour_join(p_post uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.join_event(p_post => p_post);
end $$;

create function public.withdraw_join(p_tour uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.tour_join_requests set status = 'withdrawn' where tour_id = p_tour and user_id = auth.uid() and status = 'asked';
  if found then delete from public.notifications where kind = 'tour' and title = 'Join request' and actor_id = auth.uid() and link = '/tours/' || p_tour; end if;
end $$;

create or replace function public.tour_requests(p_tour uuid) returns table (user_id uuid, full_name text, avatar text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.full_name, a.avatar from public.tour_join_requests q join public.profiles a on a.id = q.user_id
  where q.tour_id = p_tour and q.status = 'asked' and public.tour_role(p_tour) in ('owner', 'moderator')
  order by q.created_at;
$$;

create or replace function public.respond_tour_request(p_tour uuid, p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.tours; v_no integer;
begin
  if coalesce(public.tour_role(p_tour), '') not in ('owner', 'moderator') then raise exception 'Only the admin or a moderator can answer'; end if;
  select * into v from public.tours where id = p_tour for update;
  if not exists (select 1 from public.tour_join_requests where tour_id = p_tour and user_id = p_user and status = 'asked') then return; end if; -- answered or withdrawn meanwhile
  if not p_accept then
    update public.tour_join_requests set status = 'declined', declines = declines + 1, declined_at = now() where tour_id = p_tour and user_id = p_user returning declines into v_no;
    insert into public.notifications (user_id, kind, title, body, link)
    values (p_user, 'tour', 'Not this time', left('The admin of ' || v.title || ' said no.' || case when v_no < 3 then ' You can ask again after 24 hours.' else '' end, 200), '/events');
    return;
  end if;
  if v.status <> 'planning' then raise exception 'This event is over'; end if;
  if (select count(*) from public.tour_members where tour_id = p_tour) >= 30 then raise exception 'This event is full (30 people)'; end if;
  delete from public.tour_join_requests where tour_id = p_tour and user_id = p_user;
  insert into public.tour_members (tour_id, user_id) values (p_tour, p_user) on conflict do nothing;
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user, 'tour', 'You are in', left('You were added to ' || v.title || '.', 200), '/tours/' || p_tour);
end $$;

-- someone who was removed cannot come straight back through an open door
create or replace function public.remove_tour_member(p_tour uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_mine text := public.tour_role(p_tour); v_theirs text;
begin
  select role into v_theirs from public.tour_members where tour_id = p_tour and user_id = p_user;
  if v_theirs is null then raise exception 'This person is not in the tour'; end if;
  if p_user = auth.uid() then raise exception 'Use Leave tour instead'; end if;
  if not (v_mine = 'owner' or (v_mine = 'moderator' and v_theirs = 'member')) then
    raise exception 'You can''t remove this person';
  end if;
  delete from public.tour_members where tour_id = p_tour and user_id = p_user;
  insert into public.tour_join_requests (tour_id, user_id, status, declines, declined_at) values (p_tour, p_user, 'declined', 1, now())
  on conflict (tour_id, user_id) do update set status = 'declined', declines = public.tour_join_requests.declines + 1, declined_at = now();
end $$;

drop function public.tour_preview(text);
create function public.tour_preview(p_code text)
returns table (id uuid, title text, destination text, start_date date, end_date date, members integer, owner_first_name text, joined boolean, event_type text, entry text, asked boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, case when m.inside or t.entry <> 'private' then t.destination end, t.start_date, t.end_date,
         case when m.inside or t.entry <> 'private' then (select count(*)::integer from public.tour_members x where x.tour_id = t.id) end,
         split_part(p.full_name, ' ', 1), m.inside, t.event_type, t.entry,
         exists (select 1 from public.tour_join_requests q where q.tour_id = t.id and q.user_id = auth.uid() and q.status = 'asked')
  from public.tours t left join public.profiles p on p.id = t.created_by
  cross join lateral (select public.is_tour_member(t.id) as inside) m
  where t.invite_code = upper(trim(p_code)) and t.event_type <> 'direct' and auth.uid() is not null;
$$;

/** Open events of one of my communities (null: of all of them). Never gives the invite code. */
create function public.open_events(p_circle uuid default null)
returns table (id uuid, title text, event_type text, destination text, start_date date, end_date date, owner_first_name text, members integer, circle_id uuid)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.event_type, t.destination, t.start_date, t.end_date, split_part(p.full_name, ' ', 1),
         (select count(*)::integer from public.tour_members m where m.tour_id = t.id), t.circle_id
  from public.tours t join public.profiles p on p.id = t.created_by
  where t.entry = 'open' and t.circle_id is not null and (p_circle is null or t.circle_id = p_circle) and public.is_member(t.circle_id)
    and not public.is_banned(auth.uid()) and not public.is_blocked_between(t.created_by)
    and t.status = 'planning' and (t.end_date is null or t.end_date >= (now() at time zone 'Asia/Dhaka')::date)
    and not public.is_tour_member(t.id)
  order by t.start_date nulls last, t.created_at desc limit 30;
$$;

-- ---------- cards in posts and stories: always read from the real row, so a card cannot lie
create function public.event_card(p_event jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid(); k text := p_event ->> 'kind'; v_ref uuid;
  t public.tours; h public.posts; l public.listings; g public.hub_games; v_mine boolean;
  closed constant jsonb := '{"state": "closed"}';
begin
  if k not in ('tour', 'game', 'help', 'job', 'to_let') or coalesce(p_event ->> 'ref', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  v_ref := (p_event ->> 'ref')::uuid;
  if k = 'tour' then
    select * into t from public.tours where id = v_ref and event_type <> 'direct';
    if t.id is null then return closed; end if;
    v_mine := public.is_tour_member(t.id);
    return jsonb_strip_nulls(jsonb_build_object('title', t.title, 'at', t.start_date, 'type', t.event_type,
      'place', case when v_mine or t.entry = 'open' then t.destination end,
      'by', case when t.entry = 'private' then (select split_part(full_name, ' ', 1) from public.profiles where id = t.created_by) end,
      'state', case when t.status <> 'planning' or t.end_date < (now() at time zone 'Asia/Dhaka')::date then 'closed'
                    when v_mine then 'member'
                    when exists (select 1 from public.tour_join_requests q where q.tour_id = t.id and q.user_id = me and q.status = 'asked') then 'asked'
                    when t.entry = 'open' then 'join' else 'ask' end));
  elsif k = 'help' then
    select * into h from public.posts where id = v_ref;
    if h.id is null or h.status <> 'open' or h.hidden_at is not null or h.expires_at < now() then return closed; end if;
    return jsonb_build_object('title', h.title, 'type', h.type,
      'state', case when h.author_id = me then 'mine' when public.is_blocked_between(h.author_id) then 'closed'
                    when public.is_member(h.circle_id) or h.open_nearby then 'open' else 'members' end)
      || case when h.author_id = me or public.is_member(h.circle_id) or h.open_nearby then '{}'::jsonb
              else jsonb_build_object('community', (select name from public.circles where id = h.circle_id)) end;
  elsif k = 'game' then
    select * into g from public.hub_games where id = v_ref;
    if g.id is null or g.status <> 'approved' then return closed; end if;
    return jsonb_build_object('title', g.title, 'state', 'open');
  else
    select * into l from public.listings where id = v_ref and (kind = 'to_let') = (k = 'to_let');
    if l.id is null or not l.active or l.apply_by < (now() at time zone 'Asia/Dhaka')::date then return closed; end if;
    return jsonb_strip_nulls(jsonb_build_object('title', l.title, 'place', nullif(l.area, ''), 'pay', coalesce(l.pay_label, ''), 'rent', l.rent,
      'state', case when l.poster_id = me then 'mine' else 'open' end));
  end if;
end $$;

CREATE OR REPLACE FUNCTION public.set_post_extras_base(p_id uuid, p_extras jsonb, p_mentions uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := auth.uid();
  e jsonb := coalesce(p_extras, '{}');
  ev jsonb := e -> 'event';
  clean jsonb := '{}';
  p public.feed_posts;
  u uuid;
  v_title text;
  v_at text;
  v_card jsonb;
begin
  select * into p from public.feed_posts where id = p_id and author_id = me and status = 'pending' and extras = '{}'::jsonb for update;
  if not found or me is null or public.is_banned(me) then raise exception 'Post not found'; end if;
  if jsonb_typeof(e) <> 'object' or length(e::text) > 4000 then raise exception 'Too much on this post'; end if;
  if coalesce(e ->> 'location', '') <> '' then
    clean := clean || jsonb_build_object('location', left(trim(e ->> 'location'), 80));
  end if;
  if e ->> 'filter' in ('warm', 'cool', 'mono', 'faded', 'vivid') then
    clean := clean || jsonb_build_object('filter', e ->> 'filter');
  end if;
  if e ? 'overlays' then
    if not public.valid_overlays(e -> 'overlays') then raise exception 'Those stickers or words cannot be used'; end if;
    clean := clean || jsonb_build_object('overlays', e -> 'overlays');
  end if;
  if jsonb_typeof(ev) = 'object' then
    case coalesce(ev ->> 'kind', '')
      when 'tour', 'help', 'job', 'to_let' then
        v_card := public.event_card(ev);
        if v_card ->> 'state' in ('closed', 'members') or (ev ->> 'kind' = 'tour' and v_card ->> 'state' <> 'member') or (ev ->> 'kind' = 'help' and v_card ->> 'state' <> 'mine') then
          raise exception '%', case ev ->> 'kind' when 'tour' then 'You can only share an event you are in' when 'help' then 'You can only share your own open request' else 'This listing is closed' end;
        end if;
        v_title := v_card ->> 'title';
        v_at := v_card ->> 'at';
        ev := ev - 'place'; -- a card never carries a place that was typed in; what may be shown comes from the row itself
      when 'game' then
        if ev ->> 'ref' in ('relay-rush', 'twin-trails', 'spare-dash', 'safe-or-not', 'how-far', 'handshake-beat') then
          v_title := left(ev ->> 'title', 80);
        else
          select title into v_title from public.hub_games where id = (ev ->> 'ref')::uuid and status = 'approved';
          if v_title is null then raise exception 'Game not found'; end if;
        end if;
      when 'date' then
        v_title := left(trim(coalesce(ev ->> 'title', '')), 80);
        v_at := left(coalesce(ev ->> 'at', ''), 16);
        if char_length(v_title) < 3 or v_at !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then raise exception 'Give the event a name and a date'; end if;
      else
        raise exception 'Unknown event';
    end case;
    clean := clean || jsonb_build_object('event', jsonb_strip_nulls(jsonb_build_object(
      'kind', ev ->> 'kind', 'ref', ev ->> 'ref', 'title', v_title, 'at', v_at, 'place', nullif(left(trim(coalesce(ev ->> 'place', '')), 80), ''))));
  end if;
  if cardinality(coalesce(p_mentions, '{}')) > 10 then raise exception 'Tag up to 10 people'; end if;
  foreach u in array coalesce(p_mentions, '{}') loop
    if not public.can_tag(me, u) then raise exception 'You can tag only people you know here'; end if;
    insert into public.post_mentions (post_id, user_id) values (p_id, u) on conflict do nothing;
  end loop;
  update public.feed_posts set extras = clean,
    tags = public.hashtags(body || ' ' || coalesce((select string_agg(o ->> 'v', ' ') from jsonb_array_elements(clean -> 'overlays') o), ''))
  where id = p_id;
end;
$function$;

create or replace function public.post_social(p_post uuid, p_extras jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mentions', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.full_name, 'avatar', a.avatar, 'shook', public.is_handshaken(f.author_id, a.id))
                                           order by public.is_handshaken(f.author_id, a.id) desc, a.full_name)
                          from public.post_mentions m join public.profiles a on a.id = m.user_id join public.feed_posts f on f.id = m.post_id
                          where m.post_id = p_post), '[]'::jsonb),
    'going', (select count(*) from public.event_going g where g.post_id = p_post),
    'im_going', exists (select 1 from public.event_going g where g.post_id = p_post and g.user_id = auth.uid()),
    'card', c.card,
    -- for copies of the app that do not know cards yet
    'tour', case when p_extras -> 'event' ->> 'kind' = 'tour' then case c.card ->> 'state' when 'member' then 'member' when 'asked' then 'asked' else 'none' end end)
  from (select public.event_card(p_extras -> 'event') as card) c;
$$;

revoke all on function public.set_event_entry(uuid, text, uuid), public.enter_event(uuid, boolean), public.join_event(text, uuid, uuid), public.withdraw_join(uuid),
  public.tour_preview(text), public.open_events(uuid), public.event_card(jsonb) from public, anon, authenticated;
grant execute on function public.set_event_entry(uuid, text, uuid), public.join_event(text, uuid, uuid), public.withdraw_join(uuid), public.tour_preview(text), public.open_events(uuid) to authenticated;
