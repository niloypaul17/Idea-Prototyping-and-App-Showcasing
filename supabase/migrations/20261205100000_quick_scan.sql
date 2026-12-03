-- Quick scan: help or get help near where you are, even outside your circles (owner, 3 Dec).
--
-- Requests stay circle-only unless the author switches on "Also show to people nearby outside my
-- circle" (open_nearby; the app turns it on by default for urgent / blood asks). While such a request
-- is open, anyone signed in can see it and accept it. The exact spot still goes only to the matched
-- partner (post_locations policy, unchanged).
-- Test: tests/sql/quick_scan.test.sql (rolled back, keeps nothing).

alter table public.posts add column open_nearby boolean not null default false;
create index posts_open_nearby_idx on public.posts (approx_lat, approx_lng)
  where open_nearby and status = 'open';

-- ---------- Who sees a post ----------
-- Members of its circle; the author and the matched partner (a helper may come from outside the circle
-- through Quick scan); and anyone signed in while a shared (open_nearby) post is still open.
drop policy "Members see posts in their circles" on public.posts;
create policy "Members, partners and nearby helpers see posts" on public.posts
  for select to authenticated using (
    public.is_member(circle_id)
    or auth.uid() in (author_id, requester_id, helper_id)
    or (open_nearby and status = 'open')
  );

-- ---------- The author switches sharing on or off (only while the post is open) ----------
create function public.set_open_nearby(p_post uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.posts set open_nearby = coalesce(p_on, false)
  where id = p_post and author_id = auth.uid() and status = 'open';
  if not found then raise exception 'Only the person who posted an open request can change this'; end if;
end;
$$;

-- ---------- Accept: also allowed for shared posts ----------
-- Same as in the core migration, except the first check: members of the circle, or anyone if the
-- author shared it with people nearby.
create or replace function public.accept_post(p_post uuid, p_via text default 'browse')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  v_requester uuid;
  v_balance integer;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null or not (public.is_member(v.circle_id) or v.open_nearby) then
    raise exception 'Post not found';
  end if;
  if v.status <> 'open' then raise exception 'Someone already took this one'; end if;
  if v.author_id = auth.uid() then raise exception 'You can''t accept your own post'; end if;
  if v.expires_at < now() then raise exception 'This post has expired'; end if;

  v_requester := case when v.type = 'ask' then v.author_id else auth.uid() end;
  select credits into v_balance from public.profiles where id = v_requester for update;
  if v_balance < v.credits then
    if v_requester = auth.uid() then
      raise exception 'You need % credits for this. Help someone to earn more.', v.credits;
    else
      raise exception 'The requester is out of credits right now';
    end if;
  end if;

  update public.profiles set credits = credits - v.credits where id = v_requester;
  insert into public.credit_ledger (user_id, post_id, amount, kind, note)
  values (v_requester, v.id, -v.credits, 'hold', 'Held until the QR handshake');

  update public.posts set
    status = 'matched',
    requester_id = v_requester,
    helper_id = case when v.type = 'ask' then auth.uid() else v.author_id end,
    matched_via = case when p_via in ('on_the_way', 'nearby', 'browse', 'suggested') then p_via else 'browse' end,
    matched_at = now()
  where id = v.id;
end;
$$;

-- ---------- Quick scan ----------
-- Open, unexpired posts (not mine) in a box round a point, as the caller may see them: security
-- invoker, so the policy above decides (my circles' posts + shared posts from anywhere). The app
-- works out exact distances. Radius 200 m to 10 km.
create function public.quick_scan(
  p_lat double precision, p_lng double precision, p_radius_m integer default 2000
) returns setof public.posts language sql stable security invoker set search_path = '' as $$
  with r as (select greatest(200, least(coalesce(p_radius_m, 2000), 10000)) / 111320.0 as deg)
  select p.* from public.posts p, r
  where p.status = 'open'
    and p.expires_at > now()
    and p.author_id <> auth.uid()
    and p.approx_lat between p_lat - r.deg and p_lat + r.deg
    and p.approx_lng between p_lng - r.deg / cos(radians(p_lat)) and p_lng + r.deg / cos(radians(p_lat))
  order by (p.urgency = 'high') desc, p.created_at desc
  limit 60;
$$;

revoke execute on function public.set_open_nearby(uuid, boolean) from public, anon;
grant execute on function public.set_open_nearby(uuid, boolean) to authenticated;
revoke execute on function public.quick_scan(double precision, double precision, integer) from public, anon;
grant execute on function public.quick_scan(double precision, double precision, integer) to authenticated;
