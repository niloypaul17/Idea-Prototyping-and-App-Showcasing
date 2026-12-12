-- Indexes for the foreign keys added by the vault, relay safety and kudos migrations
-- (a test checks that every foreign key has one), and accept_post without the extra block check:
-- blocked pairs are already stopped, with a clear message, by the posts_guard trigger.
create index trust_vouches_by_user on public.trust_vouches (by_user);
create index trust_strikes_user on public.trust_strikes (user_id);
create index trust_strikes_by_user on public.trust_strikes (by_user);
create index trust_strikes_dispute on public.trust_strikes (dispute_id);
create index spot_grants_viewer on public.spot_grants (viewer_id);
create index relay_handovers_post on public.relay_handovers (post_id);
create index relay_handovers_receiver on public.relay_handovers (receiver_id);
create index relay_disputes_post on public.relay_disputes (post_id);
create index relay_disputes_reporter on public.relay_disputes (reporter_id);
create index relay_disputes_suspect on public.relay_disputes (suspect_id);
create index relay_disputes_decided_by on public.relay_disputes (decided_by);
create index kudos_from_idx on public.kudos_cards (from_user);

create or replace function public.accept_post(p_post uuid, p_via text default 'browse')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  v_requester uuid;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null or not (public.is_member(v.circle_id) or v.open_nearby) then
    raise exception 'Post not found';
  end if;
  if v.status <> 'open' then raise exception 'Someone already took this one'; end if;
  if v.author_id = auth.uid() then raise exception 'You can''t accept your own post'; end if;
  if v.expires_at < now() then raise exception 'This post has expired'; end if;
  if v.women_only and not public.is_woman(auth.uid()) then
    raise exception 'This request is set for women helpers only';
  end if;

  v_requester := case when v.type = 'ask' then v.author_id else auth.uid() end;
  update public.posts set
    status = 'matched',
    requester_id = v_requester,
    helper_id = case when v.type = 'ask' then auth.uid() else v.author_id end,
    matched_via = case when p_via in ('on_the_way', 'nearby', 'browse', 'suggested') then p_via else 'browse' end,
    matched_at = now()
  where id = v.id;
end;
$$;
