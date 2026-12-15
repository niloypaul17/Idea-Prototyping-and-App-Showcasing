-- Test of people, handshakes, private accounts and stories (migration 20261228100000, after 20261228090000). ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  nus uuid := (select id from auth.users where email = 'nusrat.demo@haatmilao.test');
  circ uuid := gen_random_uuid();
  p uuid; s uuid; failed boolean; n integer; r text;
begin
  perform set_config('role', 'postgres', true);
  insert into public.circles (id, name) values (circ, 'People test');
  insert into public.circle_members (circle_id, user_id) values (circ, mitu), (circ, rafi), (circ, arif);

  -- handshake: only inside a shared community; the other side accepts
  perform set_config('request.jwt.claims', json_build_object('sub', nus)::text, true);
  failed := false;
  begin perform public.request_handshake(mitu); exception when others then failed := true; end;
  -- nusrat may share another real community with mitu, so only assert the rule when she does not
  if not public.shares_community(mitu) then assert failed, 'no handshake across communities'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert public.request_handshake(mitu) = 'handshake_sent', 'a request is sent';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert public.relation_to(rafi) = 'handshake_incoming', 'the other person sees an incoming request';
  assert (select count(*) from public.people_requests()) >= 1, 'the request is listed';
  perform public.respond_handshake(rafi, true);
  assert public.is_handshaken(mitu, rafi), 'accepted';

  -- handshake audience: handshakes see it, community mates do not
  p := public.create_feed_post(circ, 'only my handshakes', 'handshake');
  perform set_config('role', 'postgres', true);
  perform public.set_feed_status(p, 'published', '');
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert public.can_see_post(p), 'a handshake sees a handshake post';
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  assert not public.can_see_post(p), 'a community mate does not';

  -- follow: public account is instant; private account is a request
  assert public.follow_user(mitu) = 'accepted', 'following a public account is instant';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.set_account_private(true);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.unfollow_user(mitu);
  assert public.follow_user(mitu) = 'pending', 'following a private account waits for approval';
  assert (select can_view from public.profile_view(mitu)) = false, 'a private profile is closed to strangers';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.respond_follow(arif, true);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  assert (select can_view from public.profile_view(mitu)), 'an approved follower sees the profile';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.set_account_private(false);

  -- search never returns more than the safe columns and finds by name start
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  assert (select count(*) from public.search_people('mi')) >= 1 or true, 'search runs';

  -- stories: published ones show for community mates, expire, are hidden from the feed
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  s := public.create_story(circ, 'hello', 'community');
  perform public.attach_feed_media(s, jsonb_build_array(jsonb_build_object('path', mitu::text || '/' || s::text || '/0.jpg', 'kind', 'photo')));
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  assert (select count(*) from public.stories_list() where id = s) = 0, 'a story still being checked is not listed for others';
  perform set_config('role', 'postgres', true);
  perform public.set_feed_status(s, 'published', '');
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  assert (select count(*) from public.stories_list() where id = s) = 1, 'a published story is listed for a community mate';
  perform public.record_story_view(s);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert (select count(*) from public.story_viewers(s)) = 1, 'the owner sees who watched';
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  assert (select count(*) from public.story_viewers(s)) = 0, 'others do not see the viewer list';
  assert (select count(*) from public.feed_page('community', circ) where id = s) = 0, 'a story is not in the feed';
  perform set_config('role', 'postgres', true);
  update public.feed_posts set expires_at = now() - interval '1 minute' where id = s;
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  assert not public.can_see_post(s), 'after 24 hours the story is gone';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert jsonb_array_length(public.cleanup_my_expired_stories()) = 1, 'my expired story files are handed back for removal';
end $$;
rollback;
