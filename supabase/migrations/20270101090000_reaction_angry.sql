-- A seventh reaction: Angry (owner, 23 Dec). Only the list of allowed kinds changes; react_feed stays as it was otherwise.
alter table public.feed_reactions drop constraint feed_reactions_kind_check;
alter table public.feed_reactions add constraint feed_reactions_kind_check
  check (kind in ('like', 'love', 'haha', 'wow', 'sad', 'care', 'angry'));

create or replace function public.react_feed(p_post uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v_old text;
begin
  if me is null or public.is_banned(me) then raise exception 'Please sign in first'; end if;
  if p_kind is not null and p_kind not in ('like', 'love', 'haha', 'wow', 'sad', 'care', 'angry') then raise exception 'Unknown reaction'; end if;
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
