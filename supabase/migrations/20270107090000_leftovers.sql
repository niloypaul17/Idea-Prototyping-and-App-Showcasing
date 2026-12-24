-- Leftovers of the 24 Dec plan: a limit on people search, reports on game comments, and a daily tidy-up of
-- files nobody needs any more. The files themselves are deleted by the Edge Function "clean-up" (files must
-- go through the storage service); this migration only says which ones.

-- ---------- people search: 120 an hour (the box searches while you type, so one name is a few searches) ----------
create table public.people_search_counts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  since timestamptz not null default now(),
  n integer not null default 1
);
alter table public.people_search_counts enable row level security; -- no policies: only search_people uses it
revoke all on public.people_search_counts from anon, authenticated;

create or replace function public.search_people(p_q text) returns table (id uuid, full_name text, avatar text, is_private boolean, relation text, same_community boolean)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare q text := trim(coalesce(p_q, '')); me uuid := auth.uid(); v_n integer;
begin
  if me is null or public.is_banned(me) or char_length(q) < 2 then return; end if;
  insert into public.people_search_counts as c (user_id) values (me)
  on conflict (user_id) do update set
    n = case when c.since < now() - interval '1 hour' then 1 else c.n + 1 end,
    since = case when c.since < now() - interval '1 hour' then now() else c.since end
  returning c.n into v_n;
  if v_n > 120 then raise exception 'That is a lot of searches. Try again in a little while.'; end if;
  q := replace(replace(replace(q, '\', ''), '%', ''), '_', '');
  return query
    select p.id, p.full_name, p.avatar, p.is_private, public.relation_to(p.id), public.shares_community(p.id)
    from public.profiles p
    where p.id <> me
      and (p.full_name ilike q || '%' or p.full_name ilike '% ' || q || '%')
      and not public.is_banned(p.id) and not public.is_blocked_pair(me, p.id)
    order by public.shares_community(p.id) desc, p.full_name
    limit 20;
end;
$$;

-- ---------- reports on game comments ----------
alter table public.reports drop constraint reports_kind_check;
alter table public.reports add constraint reports_kind_check
  check (kind in ('post', 'message', 'listing', 'tour', 'place_question', 'user', 'feed_post', 'feed_comment', 'hub_comment'));
do $$
declare d text; v_at text := 'when ''feed_comment'' then';
begin
  d := pg_get_functiondef('public.report_content(text,uuid,text,text)'::regprocedure);
  if array_length(string_to_array(d, v_at), 1) <> 2 then raise exception 'report_content changed, check this migration'; end if;
  execute replace(d, v_at, 'when ''hub_comment'' then
      select null, c.user_id, c.body
      into v_circle, v_user, v_snap
      from public.hub_comments c join public.hub_games g on g.id = c.game_id
      where c.id = p_target and (g.status = ''approved'' or g.owner_id = auth.uid());
    ' || v_at);
  d := pg_get_functiondef('public.handle_report(text,uuid,text)'::regprocedure);
  if array_length(string_to_array(d, v_at), 1) <> 2 then raise exception 'handle_report changed, check this migration'; end if;
  execute replace(d, v_at, 'when ''hub_comment'' then
        delete from public.hub_comments where id = p_target;
      ' || v_at);
end;
$$;

-- ---------- which files can go ----------
-- When was a game (or a new version of one) turned down? Its files stay for 30 days, so the maker can fix it.
alter table public.hub_games add column closed_at timestamptz;
alter table public.hub_drafts add column closed_at timestamptz;
create function public.stamp_closed() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status not in ('rejected', 'removed') then new.closed_at := null;
  elsif old.status is distinct from new.status or new.closed_at is null then new.closed_at := now(); end if;
  return new;
end;
$$;
create trigger hub_games_closed before update of status on public.hub_games for each row execute function public.stamp_closed();
create trigger hub_drafts_closed before update of status on public.hub_drafts for each row execute function public.stamp_closed();
update public.hub_games set closed_at = now() where status in ('rejected', 'removed');
update public.hub_drafts set closed_at = now() where status = 'rejected';

-- Game files: 30 days after "not accepted" the game lets go of them; a file no game uses goes after 2 days
-- (old versions, deleted games, uploads that were never sent in). The game's texts always stay.
-- Relay photos: older than 30 days, once the relay is over and no theft report about it is still open.
create function public.stale_files() returns table (bucket text, path text)
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.hub_drafts d where d.status = 'rejected' and d.closed_at < now() - interval '30 days';
  update public.hub_games g set cover_path = null, shots = '{}', web_file = null, dl_file = null, dl_name = null, dl_size = null, extra = g.extra - 'banner'
  where g.status in ('rejected', 'removed') and g.closed_at < now() - interval '30 days'
    and (g.cover_path is not null or g.web_file is not null or g.dl_file is not null or g.shots <> '{}' or g.extra ? 'banner');
  return query
    select o.bucket_id::text, o.name::text from storage.objects o
    where (o.bucket_id in ('game-media', 'game-files') and o.created_at < now() - interval '2 days' and not public.game_file_in_use(o.name))
       or (o.bucket_id = 'relay-photos' and o.created_at < now() - interval '30 days'
           and not exists (select 1 from public.posts p where p.id::text = split_part(o.name, '/', 1)
                           and (p.status in ('open', 'matched')
                                or exists (select 1 from public.relay_disputes d where d.post_id = p.id and d.status = 'open'))))
    order by o.created_at
    limit 500;
end;
$$;
revoke execute on function public.stale_files, public.stamp_closed from public, anon, authenticated;
grant execute on function public.stale_files to service_role;

-- ---------- an index for every link between tables (deleting an account looks these up) ----------
create index application_messages_sender_id on public.application_messages (sender_id);
create index event_going_user_id on public.event_going (user_id);
create index feed_comments_author_id on public.feed_comments (author_id);
create index feed_reactions_user_id on public.feed_reactions (user_id);
create index handshake_links_requested_by on public.handshake_links (requested_by);
create index hub_comments_user_id on public.hub_comments (user_id);
create index phone_reveals_listing_id on public.phone_reveals (listing_id);
create index post_mentions_user_id on public.post_mentions (user_id);
create index story_views_viewer_id on public.story_views (viewer_id);
create index tour_join_requests_user_id on public.tour_join_requests (user_id);
