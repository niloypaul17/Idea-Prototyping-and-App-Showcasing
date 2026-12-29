-- A shared link opens for people without an account (owner, 29 Dec): one item, only to look at. Only the Edge Function
-- "shared" may call this, and only with the exact id or code, so nobody without an account can list or search anything.
-- null: it is not for everyone (another audience, a private account, a request for members), or it is gone.
create function public.shared_view(p_kind text, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid; v_kind text; v_details text; v_card jsonb;
begin
  if p_kind = 'event' then
    select t.id into v_id from public.tours t where t.invite_code = upper(p_ref) and t.event_type <> 'direct' and not public.is_banned(t.created_by);
    v_kind := 'tour';
  elsif p_ref !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  elsif p_kind = 'feed' then
    return (
      select jsonb_build_object('id', p.id, 'author_id', p.author_id, 'author_name', a.full_name, 'author_avatar', a.avatar, 'body', p.body,
        'audience', p.audience, 'status', p.status, 'media', p.media, 'created_at', p.created_at, 'extras', p.extras, 'social', public.post_social(p.id, p.extras),
        'reactions', coalesce((select jsonb_object_agg(r.kind, r.n) from (select x.kind, count(*) as n from public.feed_reactions x where x.post_id = p.id group by x.kind) r), '{}'),
        'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id))
      from public.feed_posts p join public.profiles a on a.id = p.author_id
      where p.id = p_ref::uuid and p.status = 'published' and p.audience = 'public' and not p.is_story
        and (p.expires_at is null or p.expires_at > now()) and not a.is_private and not public.is_banned(p.author_id));
  elsif p_kind = 'help' then -- the title only, and only of requests that are open to everyone nearby
    select h.id, 'help' into v_id, v_kind from public.posts h where h.id = p_ref::uuid and h.open_nearby and not public.is_banned(h.author_id);
  elsif p_kind = 'listing' then
    select l.id, case l.kind when 'internship' then 'job' else l.kind end, l.details into v_id, v_kind, v_details
    from public.listings l where l.id = p_ref::uuid and l.active and (l.poster_id is null or not public.is_banned(l.poster_id));
  elsif p_kind = 'game' then
    select g.id, 'game' into v_id, v_kind from public.hub_games g where g.id = p_ref::uuid;
  end if;
  if v_id is null then return null; end if;
  v_card := public.event_card(jsonb_build_object('kind', v_kind, 'ref', v_id));
  if v_card is null or not v_card ? 'title' then return null; end if; -- closed
  return jsonb_build_object('event', jsonb_build_object('kind', v_kind, 'ref', v_id, 'title', v_card ->> 'title'), 'card', v_card, 'details', coalesce(v_details, ''));
end $$;
revoke all on function public.shared_view(text, text) from public, anon, authenticated;
grant execute on function public.shared_view(text, text) to service_role;
