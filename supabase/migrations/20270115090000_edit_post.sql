-- People can change the words of their own post and who sees it (owner, 29 Dec). Photos and videos stay as they were checked.
-- extras.edited says when; only the database sets it. Answers with the new extras.
create function public.edit_feed_post(p_id uuid, p_body text, p_audience text, p_circle uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v public.feed_posts; v_body text := trim(coalesce(p_body, ''));
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  select * into v from public.feed_posts where id = p_id and author_id = me and status = 'published' and not is_story for update;
  if not found then raise exception 'Post not found'; end if;
  if p_audience is null or p_audience not in ('public', 'community', 'handshake', 'private') then raise exception 'Pick who can see this post'; end if;
  if char_length(v_body) > 2000 then raise exception 'Keep the post under 2000 characters'; end if;
  if v_body = '' and v.media = '[]'::jsonb then raise exception 'Write something first'; end if;
  if p_audience = 'community' and (v.audience <> 'community' or p_circle is distinct from v.circle_id) then
    if p_circle is null then raise exception 'Pick a community'; end if;
    if not public.is_member(p_circle) then raise exception 'Join this community first'; end if;
    v.circle_id := p_circle;
  end if;
  perform set_config('haatmilao.checker', 'on', true); -- past the lock on checked posts: words are not checked
  update public.feed_posts set body = v_body, audience = p_audience, circle_id = v.circle_id, extras = extras || jsonb_build_object('edited', now())
  where id = p_id returning extras into v.extras;
  perform set_config('haatmilao.checker', '', true);
  return v.extras;
end $$;
revoke all on function public.edit_feed_post(uuid, text, text, uuid) from public, anon;
grant execute on function public.edit_feed_post(uuid, text, text, uuid) to authenticated;

-- the hashtags follow the new words
drop trigger feed_posts_tags on public.feed_posts;
create trigger feed_posts_tags before insert or update of body on public.feed_posts for each row execute function public.feed_set_tags();
