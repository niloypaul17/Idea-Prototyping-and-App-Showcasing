-- People and stories (step 2 of the feed): search people, follow, handshake (same community only), private accounts,
-- 24-hour stories, a profile view. Stories are feed posts with is_story = true, so they use the same AI check
-- (feed-scan), the same private file bucket and the same can_see_post rule (plus an expiry).

alter table public.feed_posts add column is_story boolean not null default false;
alter table public.feed_posts add column expires_at timestamptz;
create index feed_posts_story on public.feed_posts (created_at desc) where is_story;
grant select (is_story, expires_at) on public.feed_posts to authenticated;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('mention', 'everyone', 'tour', 'admin', 'enquiry', 'feed_comment', 'people'));

create table public.story_views (
  story_id uuid not null references public.feed_posts (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
alter table public.story_views enable row level security; -- read only through the functions below

-- an expired story is gone for everyone
create or replace function public.can_see_post(p_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p public.feed_posts;
  v_private boolean;
begin
  if me is null or public.is_banned(me) then return false; end if;
  select * into p from public.feed_posts where id = p_id;
  if not found or p.status = 'deleted' then return false; end if;
  if p.expires_at is not null and p.expires_at <= now() then return false; end if;
  if p.author_id = me then return true; end if;
  if p.status <> 'published' or public.is_banned(p.author_id) or public.is_blocked_pair(me, p.author_id) then return false; end if;
  select is_private into v_private from public.profiles where id = p.author_id;
  return case p.audience
    when 'handshake' then public.is_handshaken(me, p.author_id)
    when 'community' then public.is_member(p.circle_id) and (not v_private or public.is_handshaken(me, p.author_id) or public.is_following(me, p.author_id))
    when 'public' then (not v_private or public.is_handshaken(me, p.author_id) or public.is_following(me, p.author_id))
    else false
  end;
end;
$$;

-- the handshake audience opens; stories do not count toward the 5 posts an hour
create or replace function public.create_feed_post(p_circle uuid, p_body text, p_audience text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid;
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  if p_audience not in ('public', 'community', 'handshake', 'private') then raise exception 'Pick who can see this post'; end if;
  if char_length(v_body) > 2000 then raise exception 'Keep the post under 2000 characters'; end if;
  if not public.is_member(p_circle) then raise exception 'Join this community first'; end if;
  if (select count(*) from public.feed_posts where author_id = me and not is_story and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'You can post 5 times an hour. Try again later.';
  end if;
  insert into public.feed_posts (author_id, circle_id, body, audience) values (me, p_circle, v_body, p_audience) returning id into v_id;
  return v_id;
end;
$$;

create function public.create_story(p_circle uuid, p_text text, p_audience text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_text text := trim(coalesce(p_text, ''));
  v_id uuid;
begin
  if me is null or public.is_banned(me) then raise exception 'Please sign in first'; end if;
  if p_audience not in ('public', 'community', 'handshake') then raise exception 'Pick who can see this story'; end if;
  if char_length(v_text) > 200 then raise exception 'Keep the words under 200 characters'; end if;
  if not public.is_member(p_circle) then raise exception 'Join this community first'; end if;
  if (select count(*) from public.feed_posts where author_id = me and is_story and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You can add 10 stories a day.';
  end if;
  insert into public.feed_posts (author_id, circle_id, body, audience, is_story, expires_at)
  values (me, p_circle, v_text, p_audience, true, now() + interval '24 hours') returning id into v_id;
  return v_id;
end;
$$;

-- the feed page again: stories stay out of it; a new 'author' scope (a profile's Posts tab)
drop function public.feed_page(text, uuid, timestamptz, integer, uuid);
create function public.feed_page(p_scope text, p_circle uuid default null, p_before timestamptz default null, p_limit integer default 10, p_post uuid default null, p_author uuid default null)
returns table (id uuid, author_id uuid, author_name text, author_avatar text, circle_id uuid, body text, audience text, status text,
               reject_reason text, media jsonb, created_at timestamptz, reactions jsonb, my_reaction text, comment_count integer)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or public.is_banned(me) then return; end if;
  if p_scope not in ('community', 'following', 'public', 'author') then raise exception 'Unknown feed'; end if;
  if p_scope = 'community' and (p_circle is null or not public.is_member(p_circle)) then return; end if;
  if p_scope = 'author' and p_author is null then return; end if;
  return query
    select p.id, p.author_id, a.full_name, a.avatar, p.circle_id, p.body, p.audience, p.status, p.reject_reason, p.media, p.created_at,
           coalesce((select jsonb_object_agg(r.kind, r.n) from (select x.kind, count(*) as n from public.feed_reactions x where x.post_id = p.id group by x.kind) r), '{}'::jsonb),
           (select x.kind from public.feed_reactions x where x.post_id = p.id and x.user_id = me),
           (select count(*)::integer from public.feed_comments c where c.post_id = p.id)
    from public.feed_posts p
    join public.profiles a on a.id = p.author_id
    where (p_post is null or p.id = p_post)
      and (p_post is not null or not p.is_story)
      and (p_before is null or p.created_at < p_before)
      and (p_post is not null
           or (p_scope = 'community' and p.circle_id = p_circle)
           or (p_scope = 'public' and p.audience = 'public')
           or (p_scope = 'author' and p.author_id = p_author)
           or (p_scope = 'following' and p.author_id <> me and (public.is_following(me, p.author_id) or public.is_handshaken(me, p.author_id))))
      and public.can_see_post(p.id)
    order by p.created_at desc
    limit least(greatest(coalesce(p_limit, 10), 1), 20);
end;
$$;

-- ---------- stories ----------
create function public.stories_list() returns table (id uuid, author_id uuid, author_name text, author_avatar text, media jsonb, body text,
                                                    created_at timestamptz, expires_at timestamptz, status text, seen boolean)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or public.is_banned(me) then return; end if;
  return query
    select p.id, p.author_id, a.full_name, a.avatar, p.media, p.body, p.created_at, p.expires_at, p.status,
           (p.author_id = me or exists (select 1 from public.story_views v where v.story_id = p.id and v.viewer_id = me))
    from public.feed_posts p join public.profiles a on a.id = p.author_id
    where p.is_story and p.expires_at > now() and jsonb_array_length(p.media) = 1
      and public.can_see_post(p.id)
      and (p.author_id = me or public.is_member(p.circle_id) or public.is_following(me, p.author_id) or public.is_handshaken(me, p.author_id))
    order by (p.author_id = me) desc, 10 asc, p.created_at desc
    limit 80;
end;
$$;

create function public.record_story_view(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see_post(p_id) then return; end if;
  if exists (select 1 from public.feed_posts where id = p_id and author_id = auth.uid()) then return; end if;
  insert into public.story_views (story_id, viewer_id) values (p_id, auth.uid()) on conflict do nothing;
end;
$$;

create function public.story_viewers(p_id uuid) returns table (user_id uuid, full_name text, avatar text, seen_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.viewer_id, a.full_name, a.avatar, v.seen_at
  from public.story_views v join public.profiles a on a.id = v.viewer_id
  where v.story_id = p_id and exists (select 1 from public.feed_posts p where p.id = p_id and p.author_id = auth.uid() and p.is_story)
  order by v.seen_at desc limit 200;
$$;

-- my expired stories: marked deleted, and the file paths come back so the app removes the files
create function public.cleanup_my_expired_stories() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  with gone as (
    update public.feed_posts set status = 'deleted'
    where author_id = auth.uid() and is_story and expires_at <= now() and status <> 'deleted'
    returning media)
  select coalesce(jsonb_agg(m), '[]'::jsonb) into v from gone, jsonb_array_elements(gone.media) m;
  return v;
end;
$$;

-- ---------- people ----------
create function public.relation_to(p_other uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_other = auth.uid() then 'self'
    when public.is_handshaken(auth.uid(), p_other) then 'handshake'
    when exists (select 1 from public.handshake_links h where h.a_id = least(auth.uid(), p_other) and h.b_id = greatest(auth.uid(), p_other) and h.status = 'pending' and h.requested_by = auth.uid()) then 'handshake_sent'
    when exists (select 1 from public.handshake_links h where h.a_id = least(auth.uid(), p_other) and h.b_id = greatest(auth.uid(), p_other) and h.status = 'pending') then 'handshake_incoming'
    when public.is_following(auth.uid(), p_other) then 'following'
    when exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p_other and f.status = 'pending') then 'follow_sent'
    else 'none'
  end;
$$;

create function public.shares_community(p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.circle_members a join public.circle_members b on b.circle_id = a.circle_id
                 where a.user_id = auth.uid() and b.user_id = p_other);
$$;

create function public.search_people(p_q text) returns table (id uuid, full_name text, avatar text, is_private boolean, relation text, same_community boolean)
language plpgsql stable security definer set search_path = '' as $$
declare q text := trim(coalesce(p_q, ''));
begin
  if auth.uid() is null or public.is_banned(auth.uid()) or char_length(q) < 2 then return; end if;
  q := replace(replace(replace(q, '\', ''), '%', ''), '_', '');
  return query
    select p.id, p.full_name, p.avatar, p.is_private, public.relation_to(p.id), public.shares_community(p.id)
    from public.profiles p
    where p.id <> auth.uid()
      and (p.full_name ilike q || '%' or p.full_name ilike '% ' || q || '%')
      and not public.is_banned(p.id) and not public.is_blocked_pair(auth.uid(), p.id)
    order by public.shares_community(p.id) desc, p.full_name
    limit 20;
end;
$$;

create function public.profile_view(p_user uuid) returns table (id uuid, full_name text, avatar text, bio text, is_private boolean, verified boolean,
  relation text, same_community boolean, can_view boolean, followers integer, handshakes integer, posts integer)
language plpgsql stable security definer set search_path = '' as $$
declare r text; v_can boolean;
begin
  if auth.uid() is null or public.is_banned(auth.uid()) or public.is_blocked_pair(auth.uid(), p_user) then return; end if;
  r := public.relation_to(p_user);
  select (r in ('self', 'handshake', 'following') or not pr.is_private) into v_can from public.profiles pr where pr.id = p_user;
  return query
    select p.id, p.full_name, p.avatar, case when v_can then p.bio else '' end, p.is_private, p.verified, r, public.shares_community(p.id), v_can,
           (select count(*)::integer from public.follows f where f.followee_id = p.id and f.status = 'accepted'),
           (select count(*)::integer from public.handshake_links h where p.id in (h.a_id, h.b_id) and h.status = 'accepted'),
           case when v_can then (select count(*)::integer from public.feed_posts x where x.author_id = p.id and not x.is_story and x.status = 'published' and public.can_see_post(x.id)) else 0 end
    from public.profiles p where p.id = p_user and not public.is_banned(p.id);
end;
$$;

create function public.set_account_private(p_private boolean) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set is_private = coalesce(p_private, false) where id = auth.uid();
$$;

create function public.follow_user(p_target uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v_status text; v_name text;
begin
  if me is null or public.is_banned(me) then raise exception 'Please sign in first'; end if;
  if p_target = me then raise exception 'You cannot follow yourself'; end if;
  if public.is_blocked_pair(me, p_target) or public.is_banned(p_target) or not exists (select 1 from public.profiles where id = p_target) then raise exception 'Person not found'; end if;
  if (select count(*) from public.follows where follower_id = me and created_at > now() - interval '1 hour') >= 30 then raise exception 'Slow down a little'; end if;
  v_status := case when (select is_private from public.profiles where id = p_target) and not public.is_handshaken(me, p_target) then 'pending' else 'accepted' end;
  insert into public.follows (follower_id, followee_id, status) values (me, p_target, v_status) on conflict do nothing;
  if v_status = 'pending' then
    select full_name into v_name from public.profiles where id = me;
    insert into public.notifications (user_id, kind, title, body, link) values (p_target, 'people', 'Follow request', v_name || ' wants to follow you.', '/people');
  end if;
  return v_status;
end;
$$;

create function public.unfollow_user(p_target uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.follows where follower_id = auth.uid() and followee_id = p_target;
$$;

create function public.respond_follow(p_follower uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_accept then
    update public.follows set status = 'accepted' where follower_id = p_follower and followee_id = auth.uid() and status = 'pending';
  else
    delete from public.follows where follower_id = p_follower and followee_id = auth.uid() and status = 'pending';
  end if;
end;
$$;

create function public.request_handshake(p_target uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v_name text; v_row public.handshake_links;
begin
  if me is null or public.is_banned(me) then raise exception 'Please sign in first'; end if;
  if p_target = me then raise exception 'That is you'; end if;
  if public.is_blocked_pair(me, p_target) or public.is_banned(p_target) then raise exception 'Person not found'; end if;
  if not public.shares_community(p_target) then raise exception 'You can shake hands only with people in the same community'; end if;
  select * into v_row from public.handshake_links where a_id = least(me, p_target) and b_id = greatest(me, p_target);
  if found then
    if v_row.status = 'accepted' then return 'handshake'; end if;
    if v_row.requested_by <> me then -- they asked first: this accepts
      update public.handshake_links set status = 'accepted' where a_id = v_row.a_id and b_id = v_row.b_id;
      return 'handshake';
    end if;
    return 'handshake_sent';
  end if;
  if (select count(*) from public.handshake_links where requested_by = me and created_at > now() - interval '1 hour') >= 20 then raise exception 'Slow down a little'; end if;
  insert into public.handshake_links (a_id, b_id, requested_by) values (least(me, p_target), greatest(me, p_target), me);
  select full_name into v_name from public.profiles where id = me;
  insert into public.notifications (user_id, kind, title, body, link) values (p_target, 'people', 'Handshake request', v_name || ' wants to shake hands.', '/people');
  return 'handshake_sent';
end;
$$;

create function public.respond_handshake(p_other uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_accept then
    update public.handshake_links set status = 'accepted'
    where a_id = least(auth.uid(), p_other) and b_id = greatest(auth.uid(), p_other) and status = 'pending' and requested_by = p_other;
  else
    delete from public.handshake_links
    where a_id = least(auth.uid(), p_other) and b_id = greatest(auth.uid(), p_other) and status = 'pending' and requested_by = p_other;
  end if;
end;
$$;

create function public.remove_handshake(p_other uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.handshake_links where a_id = least(auth.uid(), p_other) and b_id = greatest(auth.uid(), p_other);
$$;

create function public.people_requests() returns table (kind text, user_id uuid, full_name text, avatar text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select 'handshake', p.id, p.full_name, p.avatar, h.created_at
  from public.handshake_links h join public.profiles p on p.id = h.requested_by
  where h.status = 'pending' and h.requested_by <> auth.uid() and auth.uid() in (h.a_id, h.b_id)
  union all
  select 'follow', p.id, p.full_name, p.avatar, f.created_at
  from public.follows f join public.profiles p on p.id = f.follower_id
  where f.status = 'pending' and f.followee_id = auth.uid()
  order by 5 desc;
$$;

revoke execute on function public.create_story, public.feed_page, public.stories_list, public.record_story_view, public.story_viewers,
  public.cleanup_my_expired_stories, public.relation_to, public.shares_community, public.search_people, public.profile_view,
  public.set_account_private, public.follow_user, public.unfollow_user, public.respond_follow, public.request_handshake,
  public.respond_handshake, public.remove_handshake, public.people_requests, public.create_feed_post, public.can_see_post from public, anon;
grant execute on function public.create_story, public.feed_page, public.stories_list, public.record_story_view, public.story_viewers,
  public.cleanup_my_expired_stories, public.relation_to, public.shares_community, public.search_people, public.profile_view,
  public.set_account_private, public.follow_user, public.unfollow_user, public.respond_follow, public.request_handshake,
  public.respond_handshake, public.remove_handshake, public.people_requests, public.create_feed_post, public.can_see_post to authenticated;
