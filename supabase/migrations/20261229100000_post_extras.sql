-- Extras on posts and stories: a place name, hashtags, tagged people, an event (tour, game or a date), a photo
-- filter and the things placed on a story (overlays). Set once by the author while the post is still "pending",
-- so the AI check (feed-scan) always reads them before anyone else can see them.

alter table public.feed_posts add column extras jsonb not null default '{}';
alter table public.feed_posts add column tags text[] not null default '{}';
create index feed_posts_tags on public.feed_posts using gin (tags);
grant select (extras, tags) on public.feed_posts to authenticated;

create table public.post_mentions (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);
alter table public.post_mentions enable row level security; -- read through feed_page and stories_list only

create table public.event_going (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);
alter table public.event_going enable row level security;

create table public.tour_join_requests (
  tour_id uuid not null references public.tours (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tour_id, user_id)
);
alter table public.tour_join_requests enable row level security;

create function public.hashtags(p text) returns text[]
language sql immutable set search_path = '' as $$
  -- letters, digits, underscore and Bangla (U+0980 to U+09FF)
  select coalesce(array(select distinct lower(m[1]) from regexp_matches(coalesce(p, ''), '#([A-Za-z0-9_ঀ-৿]{2,30})', 'g') m limit 10), '{}');
$$;

create function public.valid_overlays(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare o jsonb;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 12 then return false; end if;
  for o in select * from jsonb_array_elements(p) loop
    if coalesce(o ->> 't' not in ('text', 'sticker', 'location', 'people', 'event'), true)
       or coalesce(jsonb_typeof(o -> 'x') <> 'number' or jsonb_typeof(o -> 'y') <> 'number' or jsonb_typeof(o -> 's') <> 'number', true) then
      return false;
    end if;
    if (o ->> 'x')::numeric not between 0 and 1 or (o ->> 'y')::numeric not between 0 and 1 or (o ->> 's')::numeric not between 0.5 and 3
       or char_length(coalesce(o ->> 'v', '')) > 100
       or coalesce(o ->> 'c', 'white') not in ('white', 'ink', 'teal', 'coral', 'gold') then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- people I may tag: handshakes, people I follow or who follow me, and people in my communities
create function public.can_tag(p_me uuid, p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_other <> p_me and not public.is_blocked_pair(p_me, p_other) and not public.is_banned(p_other) and (
    public.is_handshaken(p_me, p_other) or public.is_following(p_me, p_other) or public.is_following(p_other, p_me)
    or exists (select 1 from public.circle_members a join public.circle_members b on b.circle_id = a.circle_id
               where a.user_id = p_me and b.user_id = p_other));
$$;

create function public.set_post_extras(p_id uuid, p_extras jsonb, p_mentions uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  e jsonb := coalesce(p_extras, '{}');
  ev jsonb := e -> 'event';
  clean jsonb := '{}';
  p public.feed_posts;
  u uuid;
  v_title text;
  v_at text;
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
      when 'tour' then
        select title, start_date::text into v_title, v_at from public.tours
        where id = (ev ->> 'ref')::uuid and status = 'planning' and public.is_tour_member(id);
        if v_title is null then raise exception 'You can only share a tour you are in'; end if;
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
$$;

-- hashtags typed in the words are kept even when the post has no other extras
create function public.feed_set_tags() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.tags := public.hashtags(new.body);
  return new;
end;
$$;
create trigger feed_posts_tags before insert on public.feed_posts for each row execute function public.feed_set_tags();
update public.feed_posts set tags = public.hashtags(body);

-- tagged people hear about it only once the post has passed the check
create function public.feed_notify_mentions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  select full_name into v_name from public.profiles where id = new.author_id;
  insert into public.notifications (user_id, kind, title, body, link)
  select m.user_id, 'people', 'You were tagged', v_name || ' tagged you.', case when new.is_story then '/' else '/feed/' || new.id::text end
  from public.post_mentions m where m.post_id = new.id;
  return new;
end;
$$;
create trigger feed_posts_published after update of status on public.feed_posts
  for each row when (old.status = 'pending' and new.status = 'published') execute function public.feed_notify_mentions();

create function public.remove_my_tag(p_post uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.post_mentions where post_id = p_post and user_id = auth.uid();
$$;

create function public.toggle_going(p_post uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.can_see_post(p_post)
     or not exists (select 1 from public.feed_posts where id = p_post and status = 'published' and extras -> 'event' ->> 'kind' = 'date') then
    raise exception 'Event not found';
  end if;
  delete from public.event_going where post_id = p_post and user_id = auth.uid();
  if found then return false; end if;
  insert into public.event_going (post_id, user_id) values (p_post, auth.uid());
  return true;
end;
$$;

-- what the card shows: tagged people, how many are going, and where I stand with a shared tour
create function public.post_social(p_post uuid, p_extras jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mentions', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.full_name))
                          from public.post_mentions m join public.profiles a on a.id = m.user_id where m.post_id = p_post), '[]'::jsonb),
    'going', (select count(*) from public.event_going g where g.post_id = p_post),
    'im_going', exists (select 1 from public.event_going g where g.post_id = p_post and g.user_id = auth.uid()),
    'tour', case when p_extras -> 'event' ->> 'kind' = 'tour' then
      case when public.is_tour_member((p_extras -> 'event' ->> 'ref')::uuid) then 'member'
           when exists (select 1 from public.tour_join_requests q where q.tour_id = (p_extras -> 'event' ->> 'ref')::uuid and q.user_id = auth.uid()) then 'asked'
           else 'none' end end);
$$;

create function public.request_tour_join(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v_tour public.tours; v_name text;
begin
  if me is null or public.is_banned(me) or not public.can_see_post(p_post) then raise exception 'Post not found'; end if;
  select t.* into v_tour from public.feed_posts f join public.tours t on t.id = (f.extras -> 'event' ->> 'ref')::uuid
  where f.id = p_post and f.status = 'published' and f.extras -> 'event' ->> 'kind' = 'tour';
  if v_tour.id is null or v_tour.status <> 'planning' or v_tour.end_date < (now() at time zone 'Asia/Dhaka')::date then
    raise exception 'This tour is over';
  end if;
  if exists (select 1 from public.tour_members where tour_id = v_tour.id and user_id = me) then return; end if;
  if (select count(*) from public.tour_join_requests where user_id = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Slow down a little';
  end if;
  insert into public.tour_join_requests (tour_id, user_id) values (v_tour.id, me) on conflict do nothing;
  if not found then return; end if;
  select full_name into v_name from public.profiles where id = me;
  insert into public.notifications (user_id, kind, title, body, link)
  select m.user_id, 'tour', 'Join request', v_name || ' wants to join ' || v_tour.title || '.', '/tours/' || v_tour.id::text
  from public.tour_members m where m.tour_id = v_tour.id and m.role in ('owner', 'moderator');
end;
$$;

create function public.tour_requests(p_tour uuid) returns table (user_id uuid, full_name text, avatar text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.full_name, a.avatar from public.tour_join_requests q join public.profiles a on a.id = q.user_id
  where q.tour_id = p_tour and public.tour_role(p_tour) in ('owner', 'moderator')
  order by q.created_at;
$$;

create function public.respond_tour_request(p_tour uuid, p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.tours;
begin
  if coalesce(public.tour_role(p_tour), '') not in ('owner', 'moderator') then
    raise exception 'Only the admin or a moderator can answer';
  end if;
  select * into v from public.tours where id = p_tour for update;
  delete from public.tour_join_requests where tour_id = p_tour and user_id = p_user;
  if not found or not p_accept then return; end if;
  if v.status <> 'planning' then raise exception 'This tour is over'; end if;
  if (select count(*) from public.tour_members where tour_id = p_tour) >= 30 then raise exception 'This tour is full (30 people)'; end if;
  insert into public.tour_members (tour_id, user_id) values (p_tour, p_user) on conflict do nothing;
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user, 'tour', 'You are in', 'You were added to ' || v.title || '.', '/tours/' || p_tour::text);
end;
$$;

-- the feed again, now with extras, the social bits and a 'tag' scope
drop function public.feed_page(text, uuid, timestamptz, integer, uuid, uuid);
create function public.feed_page(p_scope text, p_circle uuid default null, p_before timestamptz default null, p_limit integer default 10, p_post uuid default null, p_author uuid default null, p_tag text default null)
returns table (id uuid, author_id uuid, author_name text, author_avatar text, circle_id uuid, body text, audience text, status text,
               reject_reason text, media jsonb, created_at timestamptz, reactions jsonb, my_reaction text, comment_count integer,
               extras jsonb, social jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or public.is_banned(me) then return; end if;
  if p_scope not in ('community', 'following', 'public', 'author', 'tag') then raise exception 'Unknown feed'; end if;
  if p_scope = 'community' and (p_circle is null or not public.is_member(p_circle)) then return; end if;
  if p_scope = 'author' and p_author is null then return; end if;
  if p_scope = 'tag' and p_tag is null then return; end if;
  return query
    select p.id, p.author_id, a.full_name, a.avatar, p.circle_id, p.body, p.audience, p.status, p.reject_reason, p.media, p.created_at,
           coalesce((select jsonb_object_agg(r.kind, r.n) from (select x.kind, count(*) as n from public.feed_reactions x where x.post_id = p.id group by x.kind) r), '{}'::jsonb),
           (select x.kind from public.feed_reactions x where x.post_id = p.id and x.user_id = me),
           (select count(*)::integer from public.feed_comments c where c.post_id = p.id),
           p.extras, public.post_social(p.id, p.extras)
    from public.feed_posts p
    join public.profiles a on a.id = p.author_id
    where (p_post is null or p.id = p_post)
      and (p_post is not null or not p.is_story)
      and (p_before is null or p.created_at < p_before)
      and (p_post is not null
           or (p_scope = 'community' and p.circle_id = p_circle)
           or (p_scope = 'public' and p.audience = 'public')
           or (p_scope = 'author' and p.author_id = p_author)
           or (p_scope = 'tag' and p.tags @> array[lower(p_tag)])
           or (p_scope = 'following' and p.author_id <> me and (public.is_following(me, p.author_id) or public.is_handshaken(me, p.author_id))))
      and public.can_see_post(p.id)
    order by p.created_at desc
    limit least(greatest(coalesce(p_limit, 10), 1), 20);
end;
$$;

drop function public.stories_list();
create function public.stories_list() returns table (id uuid, author_id uuid, author_name text, author_avatar text, media jsonb, body text,
                                                    created_at timestamptz, expires_at timestamptz, status text, seen boolean, extras jsonb, social jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or public.is_banned(me) then return; end if;
  return query
    select p.id, p.author_id, a.full_name, a.avatar, p.media, p.body, p.created_at, p.expires_at, p.status,
           (p.author_id = me or exists (select 1 from public.story_views v where v.story_id = p.id and v.viewer_id = me)),
           p.extras, public.post_social(p.id, p.extras)
    from public.feed_posts p join public.profiles a on a.id = p.author_id
    where p.is_story and p.expires_at > now() and jsonb_array_length(p.media) = 1
      and public.can_see_post(p.id)
      and (p.author_id = me or public.is_member(p.circle_id) or public.is_following(me, p.author_id) or public.is_handshaken(me, p.author_id))
    order by (p.author_id = me) desc, 10 asc, p.created_at desc
    limit 80;
end;
$$;

revoke execute on function public.hashtags, public.valid_overlays, public.can_tag, public.set_post_extras, public.feed_set_tags,
  public.feed_notify_mentions, public.remove_my_tag, public.toggle_going, public.post_social, public.request_tour_join,
  public.tour_requests, public.respond_tour_request, public.feed_page, public.stories_list from public, anon, authenticated;
grant execute on function public.set_post_extras, public.remove_my_tag, public.toggle_going, public.request_tour_join,
  public.tour_requests, public.respond_tour_request, public.feed_page, public.stories_list to authenticated;
