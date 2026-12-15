-- The community feed (Home). Posts with text, photos and one short video; six reactions; comments; four audiences
-- (public, my community, handshakes, only me). Every post is created "pending" and stays invisible to everyone but its
-- author until the feed-scan function (Gemini, free tier) has read it and set it "published".
--
-- This file also creates the people tables (follows, handshake_links, profiles.is_private) so the one function that
-- decides who may see a post (can_see_post) is written once. The screens and RPCs for following, handshakes, private
-- accounts and stories come in the next step; until then nobody can create those rows, so "handshake" posts are seen
-- only by their author and the app does not offer that audience yet.

-- ---------- people ----------
alter table public.profiles add column is_private boolean not null default false;
grant select (is_private) on public.profiles to authenticated;

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'accepted' check (status in ('accepted', 'pending')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee on public.follows (followee_id);
alter table public.follows enable row level security;
create policy "I see my own follows" on public.follows for select to authenticated
  using ((select auth.uid()) in (follower_id, followee_id));
grant select on public.follows to authenticated;

-- a handshake is between two people of the same community; a_id < b_id so each pair is one row
create table public.handshake_links (
  a_id uuid not null references public.profiles (id) on delete cascade,
  b_id uuid not null references public.profiles (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (a_id, b_id),
  check (a_id < b_id)
);
create index handshake_links_b on public.handshake_links (b_id);
alter table public.handshake_links enable row level security;
create policy "I see my own handshakes" on public.handshake_links for select to authenticated
  using ((select auth.uid()) in (a_id, b_id));
grant select on public.handshake_links to authenticated;

create function public.is_handshaken(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.handshake_links
                 where a_id = least(p_a, p_b) and b_id = greatest(p_a, p_b) and status = 'accepted');
$$;
create function public.is_following(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.follows where follower_id = p_a and followee_id = p_b and status = 'accepted');
$$;
create function public.is_blocked_pair(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks
                 where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a));
$$;

-- ---------- posts ----------
create table public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  circle_id uuid not null references public.circles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  audience text not null default 'community' check (audience in ('public', 'community', 'handshake', 'private')),
  status text not null default 'pending' check (status in ('pending', 'published', 'rejected', 'hidden', 'deleted')),
  reject_reason text not null default '',
  -- [{ "path": "<user>/<post>/0.jpg", "kind": "photo" | "video" }]; set once by attach_feed_media while pending
  media jsonb not null default '[]' check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 5),
  scan_tries integer not null default 0,
  last_scan_at timestamptz,
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index feed_posts_circle on public.feed_posts (circle_id, created_at desc);
create index feed_posts_author on public.feed_posts (author_id, created_at desc);
alter table public.feed_posts enable row level security;

-- THE rule for who may see a post. Used by the table policy, the media policy, comments and the feed function.
create function public.can_see_post(p_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p public.feed_posts;
  v_private boolean;
begin
  if me is null or public.is_banned(me) then return false; end if;
  select * into p from public.feed_posts where id = p_id;
  if not found or p.status = 'deleted' then return false; end if;
  if p.author_id = me then return true; end if; -- my own, in any state (so I can see "checking" and "not allowed")
  if p.status <> 'published' or public.is_banned(p.author_id) or public.is_blocked_pair(me, p.author_id) then return false; end if;
  select is_private into v_private from public.profiles where id = p.author_id;
  return case p.audience
    when 'handshake' then public.is_handshaken(me, p.author_id)
    when 'community' then public.is_member(p.circle_id) and (not v_private or public.is_handshaken(me, p.author_id) or public.is_following(me, p.author_id))
    when 'public' then (not v_private or public.is_handshaken(me, p.author_id) or public.is_following(me, p.author_id))
    else false -- 'private': only the author
  end;
end;
$$;

create policy "See posts I may see" on public.feed_posts for select to authenticated using (public.can_see_post(id));
grant select (id, author_id, circle_id, body, audience, status, reject_reason, media, created_at, published_at) on public.feed_posts to authenticated;

-- ---------- reactions and comments ----------
create table public.feed_reactions (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('like', 'love', 'haha', 'wow', 'sad', 'care')),
  updated_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.feed_reactions enable row level security; -- no policy and no grant: counts come through feed_page only

create table public.feed_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index feed_comments_post on public.feed_comments (post_id, created_at);
alter table public.feed_comments enable row level security;
create policy "See comments of posts I may see" on public.feed_comments for select to authenticated using (public.can_see_post(post_id));
grant select on public.feed_comments to authenticated;
alter publication supabase_realtime add table public.feed_comments;

-- ---------- writing: only through these functions ----------
create function public.create_feed_post(p_circle uuid, p_body text, p_audience text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid;
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  if p_audience not in ('public', 'community', 'private') then raise exception 'Pick who can see this post'; end if; -- 'handshake' opens with the next step
  if char_length(v_body) > 2000 then raise exception 'Keep the post under 2000 characters'; end if;
  if not public.is_member(p_circle) then raise exception 'Join this community first'; end if;
  if (select count(*) from public.feed_posts where author_id = me and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'You can post 5 times an hour. Try again later.';
  end if;
  insert into public.feed_posts (author_id, circle_id, body, audience) values (me, p_circle, v_body, p_audience) returning id into v_id;
  return v_id;
end;
$$;

-- the app uploads the files first (path <me>/<post>/<n>.<ext>), then lists them here. Once only, while pending.
create function public.attach_feed_media(p_id uuid, p_media jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m jsonb;
  videos integer := 0;
begin
  if jsonb_typeof(p_media) <> 'array' or jsonb_array_length(p_media) not between 1 and 5 then raise exception 'Add 1 to 5 files'; end if;
  for m in select * from jsonb_array_elements(p_media) loop
    if coalesce((m ->> 'kind') not in ('photo', 'video'), true)
       or coalesce((m ->> 'path') !~ ('^' || me::text || '/' || p_id::text || '/[0-9]\.(jpg|png|webp|mp4|webm)$'), true) then
      raise exception 'Those files do not belong to this post';
    end if;
    if (m ->> 'kind') = 'video' then videos := videos + 1; end if;
  end loop;
  if videos > 1 then raise exception 'One video per post'; end if;
  update public.feed_posts set media = p_media
  where id = p_id and author_id = me and status = 'pending' and media = '[]'::jsonb;
  if not found then raise exception 'Post not found'; end if;
end;
$$;

-- the scan function (service role) decides; nobody else can publish
create function public.set_feed_status(p_id uuid, p_status text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('published', 'rejected') then raise exception 'Unknown status'; end if;
  update public.feed_posts
  set status = p_status, reject_reason = left(coalesce(p_reason, ''), 200),
      published_at = case when p_status = 'published' then now() end
  where id = p_id and status = 'pending';
end;
$$;

-- one more scan attempt for a pending post; returns the post, or nothing when it is not the author's / not pending / out of tries
create function public.start_feed_scan(p_id uuid, p_user uuid) returns table (body text, media jsonb, tries integer)
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.feed_posts where author_id = p_user and last_scan_at > now() - interval '1 hour') >= 12 then
    raise exception 'Too many posts checked this hour';
  end if;
  return query
    update public.feed_posts p set scan_tries = p.scan_tries + 1, last_scan_at = now()
    where p.id = p_id and p.author_id = p_user and p.status = 'pending' and p.scan_tries < 4
    returning p.body, p.media, p.scan_tries;
end;
$$;

-- delete my post (or, for an admin, any post). Returns the file paths: the app removes the files next
create function public.delete_feed_post(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_media jsonb; v_circle uuid; v_author uuid;
begin
  select media, circle_id, author_id into v_media, v_circle, v_author from public.feed_posts where id = p_id and status <> 'deleted';
  if not found or (v_author <> auth.uid() and not public.can_moderate(v_circle)) then raise exception 'Post not found'; end if;
  update public.feed_posts set status = 'deleted' where id = p_id;
  return v_media;
end;
$$;

create function public.react_feed(p_post uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v_old text;
begin
  if me is null or public.is_banned(me) then raise exception 'Please sign in first'; end if;
  if p_kind is not null and p_kind not in ('like', 'love', 'haha', 'wow', 'sad', 'care') then raise exception 'Unknown reaction'; end if;
  if not public.can_see_post(p_post) or not exists (select 1 from public.feed_posts where id = p_post and status = 'published') then
    raise exception 'Post not found';
  end if;
  select kind into v_old from public.feed_reactions where post_id = p_post and user_id = me;
  if p_kind is null or p_kind = v_old then
    delete from public.feed_reactions where post_id = p_post and user_id = me; -- tapping the same one again takes it back
    return;
  end if;
  if (select count(*) from public.feed_reactions where user_id = me and updated_at > now() - interval '1 hour') >= 60 then
    raise exception 'Slow down a little';
  end if;
  insert into public.feed_reactions (post_id, user_id, kind) values (p_post, me, p_kind)
  on conflict (post_id, user_id) do update set kind = excluded.kind, updated_at = now();
end;
$$;

create function public.comment_feed(p_post uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid;
  v_author uuid;
begin
  if me is null or public.is_banned(me) then raise exception 'Please sign in first'; end if;
  if char_length(v_body) not between 1 and 500 then raise exception 'Write 1 to 500 characters'; end if;
  if v_body ~* '(https?://|www\.|bit\.ly|t\.me/|wa\.me/)' then raise exception 'Links are not allowed in comments'; end if;
  select author_id into v_author from public.feed_posts where id = p_post and status = 'published';
  if not found or not public.can_see_post(p_post) then raise exception 'Post not found'; end if;
  if exists (select 1 from public.feed_comments where author_id = me and created_at > now() - interval '10 seconds') then
    raise exception 'Wait a few seconds before the next comment';
  end if;
  insert into public.feed_comments (post_id, author_id, body) values (p_post, me, v_body) returning id into v_id;
  if v_author <> me then
    insert into public.notifications (user_id, kind, title, body, link)
    values (v_author, 'feed_comment', 'New comment on your post', left(v_body, 120), '/feed/' || p_post::text);
  end if;
  return v_id;
end;
$$;

create function public.delete_feed_comment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.feed_comments c
  where c.id = p_id
    and (c.author_id = auth.uid()
         or exists (select 1 from public.feed_posts p where p.id = c.post_id and (p.author_id = auth.uid() or public.can_moderate(p.circle_id))));
  if not found then raise exception 'Comment not found'; end if;
end;
$$;

-- one page of the feed: author, counts, my reaction and the comment count come back in the same call.
-- scope: 'community' (one community), 'following' (people I follow or shook hands with), 'public' (public posts)
create function public.feed_page(p_scope text, p_circle uuid default null, p_before timestamptz default null, p_limit integer default 10, p_post uuid default null)
returns table (id uuid, author_id uuid, author_name text, author_avatar text, circle_id uuid, body text, audience text, status text,
               reject_reason text, media jsonb, created_at timestamptz, reactions jsonb, my_reaction text, comment_count integer)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or public.is_banned(me) then return; end if;
  if p_scope not in ('community', 'following', 'public') then raise exception 'Unknown feed'; end if;
  if p_scope = 'community' and (p_circle is null or not public.is_member(p_circle)) then return; end if;
  return query
    select p.id, p.author_id, a.full_name, a.avatar, p.circle_id, p.body, p.audience, p.status, p.reject_reason, p.media, p.created_at,
           coalesce((select jsonb_object_agg(r.kind, r.n) from (select x.kind, count(*) as n from public.feed_reactions x where x.post_id = p.id group by x.kind) r), '{}'::jsonb),
           (select x.kind from public.feed_reactions x where x.post_id = p.id and x.user_id = me),
           (select count(*)::integer from public.feed_comments c where c.post_id = p.id)
    from public.feed_posts p
    join public.profiles a on a.id = p.author_id
    where (p_post is null or p.id = p_post)
      and (p_before is null or p.created_at < p_before)
      and (p_post is not null
           or (p_scope = 'community' and p.circle_id = p_circle)
           or (p_scope = 'public' and p.audience = 'public')
           or (p_scope = 'following' and p.author_id <> me and (public.is_following(me, p.author_id) or public.is_handshaken(me, p.author_id))))
      and public.can_see_post(p.id)
    order by p.created_at desc
    limit least(greatest(coalesce(p_limit, 10), 1), 20);
end;
$$;

revoke execute on function public.can_see_post, public.is_handshaken, public.is_following, public.is_blocked_pair,
  public.create_feed_post, public.attach_feed_media, public.set_feed_status, public.start_feed_scan, public.delete_feed_post,
  public.react_feed, public.comment_feed, public.delete_feed_comment, public.feed_page from public, anon;
grant execute on function public.can_see_post, public.create_feed_post, public.attach_feed_media, public.delete_feed_post,
  public.react_feed, public.comment_feed, public.delete_feed_comment, public.feed_page to authenticated;
grant execute on function public.set_feed_status, public.start_feed_scan to service_role;

-- ---------- media files (private bucket; links are signed and only handed out for posts I may see) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('feed-media', 'feed-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'])
on conflict (id) do nothing;

-- path: <user>/<post>/<n>.<ext>. Files can be added only to my own PENDING post (at most 5), and never replaced:
-- once the scan has looked at a post nobody can swap a file under it.
create policy "Add files to my pending feed post" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feed-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.feed_posts p where p.id::text = (storage.foldername(name))[2] and p.author_id = (select auth.uid()) and p.status = 'pending')
    and (select count(*) from storage.objects o where o.bucket_id = 'feed-media' and (storage.foldername(o.name))[2] = (storage.foldername(name))[2]) < 5
  );
create policy "Remove files of my unpublished or deleted feed post" on storage.objects for delete to authenticated
  using (
    bucket_id = 'feed-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.feed_posts p where p.id::text = (storage.foldername(name))[2] and p.status in ('published', 'hidden'))
  );
create policy "Read files of posts I may see" on storage.objects for select to authenticated
  using (
    bucket_id = 'feed-media'
    and ((storage.foldername(name))[1] = (select auth.uid())::text
         or exists (select 1 from public.feed_posts p where p.id::text = (storage.foldername(name))[2] and public.can_see_post(p.id)))
  );

-- ---------- notifications and reports ----------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('mention', 'everyone', 'tour', 'admin', 'enquiry', 'feed_comment'));

alter table public.reports drop constraint reports_kind_check;
alter table public.reports add constraint reports_kind_check
  check (kind in ('post', 'message', 'listing', 'tour', 'place_question', 'user', 'feed_post', 'feed_comment'));

create or replace function public.report_content(p_kind text, p_target uuid, p_reason text, p_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_circle uuid;
  v_user uuid;
  v_snap text;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if p_reason is null or p_reason not in ('spam', 'scam', 'harassment', 'unsafe', 'banned_item', 'other') then
    raise exception 'Pick a reason';
  end if;
  if char_length(coalesce(p_note, '')) > 280 then raise exception 'Keep it under 280 characters'; end if;

  case p_kind
    when 'post' then
      select p.circle_id, p.author_id, p.title || case when p.body <> '' then E'\n' || p.body else '' end
      into v_circle, v_user, v_snap
      from public.posts p
      where p.id = p_target and p.hidden_at is null
        and (public.is_member(p.circle_id) or auth.uid() in (p.author_id, p.requester_id, p.helper_id)
             or (p.open_nearby and p.status = 'open'));
    when 'message' then
      select p.circle_id, m.sender_id, case when m.body <> '' then m.body else '(a photo)' end
      into v_circle, v_user, v_snap
      from public.messages m join public.posts p on p.id = m.post_id
      where m.id = p_target and m.hidden_at is null and public.is_participant(m.post_id);
    when 'listing' then
      select null, l.poster_id, l.title || case when l.details <> '' then E'\n' || l.details else '' end
      into v_circle, v_user, v_snap
      from public.listings l
      where l.id = p_target and (l.active or l.poster_id = auth.uid());
    when 'tour' then
      select null, t.created_by, t.title || ' · ' || t.destination
      into v_circle, v_user, v_snap
      from public.tours t
      where t.id = p_target and public.is_tour_member(t.id);
    when 'place_question' then
      select q.circle_id, q.asked_by, q.place_label || ': ' || q.question
      into v_circle, v_user, v_snap
      from public.place_questions q
      where q.id = p_target and q.hidden_at is null and public.is_member(q.circle_id);
    when 'user' then
      select null, pr.id, pr.full_name
      into v_circle, v_user, v_snap
      from public.profiles pr
      where pr.id = p_target;
    when 'feed_post' then
      select p.circle_id, p.author_id, case when p.body <> '' then p.body else '(a photo or video)' end
      into v_circle, v_user, v_snap
      from public.feed_posts p
      where p.id = p_target and p.status = 'published' and public.can_see_post(p.id);
    when 'feed_comment' then
      select p.circle_id, c.author_id, c.body
      into v_circle, v_user, v_snap
      from public.feed_comments c join public.feed_posts p on p.id = c.post_id
      where c.id = p_target and public.can_see_post(p.id);
    else
      raise exception 'Unknown kind';
  end case;

  if not found then raise exception 'You can only report what you can see'; end if;
  if v_user = auth.uid() then raise exception 'You can''t report your own'; end if;
  if exists (
    select 1 from public.reports
    where reporter_id = auth.uid() and kind = p_kind and target_id = p_target and status = 'open'
  ) then
    raise exception 'You already reported this';
  end if;

  insert into public.reports (reporter_id, circle_id, kind, target_id, target_user, reason, note, snapshot)
  values (auth.uid(), v_circle, p_kind, p_target, v_user, p_reason, trim(coalesce(p_note, '')), left(v_snap, 600))
  returning id into v_id;
  return v_id;
end;
$$;

-- three different people reporting a post hides it until an admin looks (dismiss brings it back)
create function public.feed_auto_hide() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'feed_post' and (select count(distinct reporter_id) from public.reports
                                  where kind = 'feed_post' and target_id = new.target_id and status = 'open') >= 3 then
    update public.feed_posts set status = 'hidden' where id = new.target_id and status = 'published';
  end if;
  return new;
end;
$$;
create trigger reports_feed_auto_hide after insert on public.reports for each row execute function public.feed_auto_hide();

create or replace function public.handle_report(p_kind text, p_target uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_circle uuid;
begin
  if p_action not in ('hide', 'dismiss') then raise exception 'Unknown action'; end if;
  select circle_id into v_circle from public.reports
  where kind = p_kind and target_id = p_target and status = 'open'
  limit 1;
  if not found then raise exception 'Nothing to handle here'; end if;
  if not public.can_moderate(v_circle) then raise exception 'Admins only'; end if;

  if p_action = 'hide' then
    case p_kind
      when 'post' then
        update public.posts
        set hidden_at = now(), status = case when status = 'open' then 'cancelled' else status end
        where id = p_target;
      when 'message' then
        update public.messages set hidden_at = now() where id = p_target;
      when 'place_question' then
        update public.place_questions set hidden_at = now() where id = p_target;
      when 'listing' then
        update public.listings set active = false where id = p_target;
      when 'feed_post' then
        update public.feed_posts set status = 'hidden' where id = p_target and status in ('published', 'hidden');
      when 'feed_comment' then
        delete from public.feed_comments where id = p_target;
      else
        raise exception 'People and tours can''t be hidden. Dismiss, or ban the person.';
    end case;
  elsif p_kind = 'feed_post' then
    update public.feed_posts set status = 'published' where id = p_target and status = 'hidden'; -- the reports were wrong
  end if;

  update public.reports
  set status = case when p_action = 'hide' then 'hidden' else 'dismissed' end,
    handled_by = auth.uid(), handled_at = now()
  where kind = p_kind and target_id = p_target and status = 'open';
end;
$$;
