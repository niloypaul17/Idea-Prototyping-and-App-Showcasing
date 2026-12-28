-- The chooser at the top can stand on "All communities" (Release 3). A post or story may have no community, every tab of
-- the feed and the stories can be limited to one community, and can_see_post stays the only thing that lets a post through.

alter table public.feed_posts alter column circle_id drop not null;
alter table public.feed_posts add constraint community_post_has_community check (audience <> 'community' or circle_id is not null);

create or replace function public.create_feed_post(p_circle uuid, p_body text, p_audience text)
returns uuid language plpgsql security definer set search_path to '' as $$
declare
  me uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid;
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  if p_audience is null or p_audience not in ('public', 'community', 'handshake', 'private') then raise exception 'Pick who can see this post'; end if;
  if char_length(v_body) > 2000 then raise exception 'Keep the post under 2000 characters'; end if;
  if p_circle is null and p_audience = 'community' then raise exception 'Pick a community'; end if;
  if p_circle is not null and not public.is_member(p_circle) then raise exception 'Join this community first'; end if;
  if (select count(*) from public.feed_posts where author_id = me and not is_story and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'You can post 5 times an hour. Try again later.';
  end if;
  insert into public.feed_posts (author_id, circle_id, body, audience) values (me, p_circle, v_body, p_audience) returning id into v_id;
  return v_id;
end $$;

create or replace function public.create_story(p_circle uuid, p_text text, p_audience text)
returns uuid language plpgsql security definer set search_path to '' as $$
declare
  me uuid := auth.uid();
  v_text text := trim(coalesce(p_text, ''));
  v_id uuid;
begin
  if me is null or public.is_banned(me) then raise exception 'Please sign in first'; end if;
  if p_audience is null or p_audience not in ('public', 'community', 'handshake', 'private') then raise exception 'Pick who can see this story'; end if;
  if char_length(v_text) > 200 then raise exception 'Keep the words under 200 characters'; end if;
  if p_circle is null and p_audience = 'community' then raise exception 'Pick a community'; end if;
  if p_circle is not null and not public.is_member(p_circle) then raise exception 'Join this community first'; end if;
  if (select count(*) from public.feed_posts where author_id = me and is_story and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You can add 10 stories a day.';
  end if;
  insert into public.feed_posts (author_id, circle_id, body, audience, is_story, expires_at)
  values (me, p_circle, v_text, p_audience, true, now() + interval '24 hours') returning id into v_id;
  return v_id;
end $$;

-- p_circle now limits every tab. 'community' stays for copies of the app that are still open somewhere.
create or replace function public.feed_page(p_scope text, p_circle uuid default null, p_before timestamptz default null, p_limit integer default 10, p_post uuid default null, p_author uuid default null, p_tag text default null)
returns table(id uuid, author_id uuid, author_name text, author_avatar text, circle_id uuid, body text, audience text, status text, reject_reason text, media jsonb, created_at timestamptz, reactions jsonb, my_reaction text, comment_count integer, extras jsonb, social jsonb)
language plpgsql stable security definer set search_path to '' as $$
declare me uuid := auth.uid();
begin
  if me is null or public.is_banned(me) then return; end if;
  if p_scope not in ('community', 'handshake', 'following', 'public', 'author', 'tag') then raise exception 'Unknown feed'; end if;
  if p_scope = 'community' and p_circle is null then return; end if;
  if p_circle is not null and not public.is_member(p_circle) then return; end if;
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
      and (p_circle is null or p_post is not null or p.circle_id = p_circle)
      and (p_post is not null
           or p_scope in ('community', 'public')
           or (p_scope = 'author' and p.author_id = p_author)
           or (p_scope = 'tag' and p.tags @> array[lower(p_tag)])
           or (p_scope = 'handshake' and p.author_id <> me and public.is_handshaken(me, p.author_id))
           -- people I shook hands with have their own tab
           or (p_scope = 'following' and p.author_id <> me and public.is_following(me, p.author_id) and not public.is_handshaken(me, p.author_id)))
      and public.can_see_post(p.id)
    order by p.created_at desc
    limit least(greatest(coalesce(p_limit, 10), 1), 20);
end $$;

drop function public.stories_list();
create function public.stories_list(p_circle uuid default null)
returns table(id uuid, author_id uuid, author_name text, author_avatar text, media jsonb, body text, created_at timestamptz, expires_at timestamptz, status text, seen boolean, extras jsonb, social jsonb, my_reaction text)
language plpgsql stable security definer set search_path to '' as $$
declare me uuid := auth.uid();
begin
  if me is null or public.is_banned(me) then return; end if;
  if p_circle is not null and not public.is_member(p_circle) then return; end if;
  return query
    select p.id, p.author_id, a.full_name, a.avatar, p.media, p.body, p.created_at, p.expires_at, p.status,
           (p.author_id = me or exists (select 1 from public.story_views v where v.story_id = p.id and v.viewer_id = me)),
           p.extras, public.post_social(p.id, p.extras),
           (select r.kind from public.feed_reactions r where r.post_id = p.id and r.user_id = me)
    from public.feed_posts p join public.profiles a on a.id = p.author_id
    where p.is_story and p.expires_at > now() and jsonb_array_length(p.media) = 1
      and (p_circle is null or p.circle_id = p_circle)
      and public.can_see_post(p.id)
    order by (p.author_id = me) desc, 10 asc, p.created_at desc
    limit 80;
end $$;
revoke execute on function public.stories_list(uuid) from public, anon;
grant execute on function public.stories_list(uuid) to authenticated;

-- My communities, the one I use most first: what I posted, asked, helped with, made or offered in the last 60 days.
create function public.my_top_community()
returns table(circle_id uuid, activity integer, members integer)
language sql stable security definer set search_path to '' as $$
  select m.circle_id,
    ((select count(*) from public.feed_posts f where f.circle_id = m.circle_id and f.author_id = m.user_id and f.created_at > now() - interval '60 days')
     + (select count(*) from public.posts p where p.circle_id = m.circle_id and m.user_id in (p.author_id, p.helper_id) and p.created_at > now() - interval '60 days')
     + (select count(*) from public.hub_games g where g.circle_id = m.circle_id and g.owner_id = m.user_id and g.created_at > now() - interval '60 days')
     + (select count(*) from public.listings l where l.circle_id = m.circle_id and l.poster_id = m.user_id and l.created_at > now() - interval '60 days'))::integer as activity,
    (select count(*) from public.circle_members x where x.circle_id = m.circle_id)::integer as members
  from public.circle_members m where m.user_id = auth.uid()
  order by 2 desc, 3 desc, 1;
$$;
revoke execute on function public.my_top_community() from public, anon;
grant execute on function public.my_top_community() to authenticated;

-- Deleting a community takes the posts that were only for it. What was meant for others too stays, without a community.
create or replace function public.admin_delete_circle(p_circle uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  if exists (select 1 from public.posts where circle_id = p_circle and status = 'matched') then
    raise exception 'This circle has help in progress';
  end if;
  update public.feed_posts set circle_id = null where circle_id = p_circle and audience <> 'community';
  delete from public.circles where id = p_circle;
  if not found then raise exception 'Circle not found'; end if;
end $$;
