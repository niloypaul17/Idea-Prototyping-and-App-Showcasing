-- Test of the community feed (migration 20261228090000): who may see what, pending/published, comments, reactions,
-- reports hiding a post, the media rules. ROLLED BACK.
-- Run: npx supabase db query --remote --yes -f tests/sql/feed.test.sql (no ERROR = pass)
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  nus uuid := (select id from auth.users where email = 'nusrat.demo@haatmilao.test');
  circ uuid := gen_random_uuid();
  p uuid; p_pub uuid; p_priv uuid; p_new uuid; failed boolean; n integer; cm uuid;
begin
  perform set_config('role', 'postgres', true);
  -- a test community: mitu, rafi and arif are in it; nusrat is not
  insert into public.circles (id, name) values (circ, 'Feed test');
  insert into public.circle_members (circle_id, user_id) values (circ, mitu), (circ, rafi), (circ, arif);

  -- 1. a new post is pending and only its author sees it
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  p := public.create_feed_post(circ, 'Hello from the campus', 'community');
  assert (select status from public.feed_posts where id = p) = 'pending', 'a new post starts pending';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert not public.can_see_post(p), 'a pending post is invisible to others';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert public.can_see_post(p), 'the author sees her pending post';

  -- 2. only the scan (service role) publishes; a member cannot call it
  failed := false;
  perform set_config('role', 'authenticated', true);
  begin perform public.set_feed_status(p, 'published', ''); exception when others then failed := true; end;
  perform set_config('role', 'postgres', true);
  assert failed, 'an ordinary user cannot publish a post';
  perform public.set_feed_status(p, 'published', '');

  -- 3. community audience: members see it, a stranger does not; public is seen by the stranger too
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert public.can_see_post(p), 'a community member sees a community post';
  perform set_config('request.jwt.claims', json_build_object('sub', nus)::text, true);
  assert not public.can_see_post(p), 'someone outside the community does not see it';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  p_pub := public.create_feed_post(circ, 'For everyone', 'public');
  p_priv := public.create_feed_post(circ, 'Just for me', 'private');
  perform set_config('role', 'postgres', true);
  perform public.set_feed_status(p_pub, 'published', '');
  perform public.set_feed_status(p_priv, 'published', '');
  perform set_config('request.jwt.claims', json_build_object('sub', nus)::text, true);
  assert public.can_see_post(p_pub), 'a public post is seen by a stranger';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert not public.can_see_post(p_priv), 'a private post is seen by nobody else';

  -- 4. the handshake audience is not offered yet; limits
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  failed := false;
  begin perform public.create_feed_post(circ, 'x', 'handshake'); exception when others then failed := true; end;
  assert failed, 'the handshake audience is refused until the handshake screens exist';
  perform set_config('request.jwt.claims', json_build_object('sub', nus)::text, true);
  failed := false;
  begin perform public.create_feed_post(circ, 'not a member', 'community'); exception when others then failed := true; end;
  assert failed, 'only members post in a community';

  -- 5. handshakes and follows open private accounts and the handshake audience (rows made by hand: the screens come later)
  perform set_config('role', 'postgres', true);
  update public.profiles set is_private = true where id = mitu;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert not public.can_see_post(p), 'a private account hides its posts from community members';
  perform set_config('role', 'postgres', true);
  insert into public.handshake_links (a_id, b_id, requested_by, status) values (least(mitu, rafi), greatest(mitu, rafi), mitu, 'accepted');
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert public.can_see_post(p), 'a handshake sees a private account''s post';
  perform set_config('role', 'postgres', true);
  update public.profiles set is_private = false where id = mitu;
  delete from public.handshake_links;

  -- 6. blocking hides both ways
  insert into public.blocks (blocker_id, blocked_id) values (rafi, mitu);
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert not public.can_see_post(p), 'a blocked pair does not see each other''s posts';
  perform set_config('role', 'postgres', true);
  delete from public.blocks;

  -- 7. comments: links refused, gap enforced, visible with the post, count in the feed page
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  cm := public.comment_feed(p, 'Nice one');
  failed := false;
  begin perform public.comment_feed(p, 'again'); exception when others then failed := true; end;
  assert failed, 'two comments within 10 seconds are refused';
  perform set_config('role', 'postgres', true);
  update public.feed_comments set created_at = now() - interval '1 minute';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  failed := false;
  begin perform public.comment_feed(p, 'see https://evil.example.com'); exception when others then failed := true; end;
  assert failed, 'links in comments are refused';
  assert (select count(*) from public.notifications where user_id = mitu and kind = 'feed_comment') = 1, 'the author is told about the comment';
  perform set_config('request.jwt.claims', json_build_object('sub', nus)::text, true);
  failed := false;
  begin perform public.comment_feed(p, 'I am outside'); exception when others then failed := true; end;
  assert failed, 'a stranger cannot comment on a community post';

  -- 8. reactions toggle and count
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.react_feed(p, 'love');
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.react_feed(p, 'love');
  select (reactions ->> 'love')::int, comment_count into n, failed from (select reactions, comment_count = 1 as comment_count from public.feed_page('community', circ, null, 10, p)) s;
  assert n = 2 and failed, 'the feed page counts reactions and comments';
  perform public.react_feed(p, 'love');
  assert (select my_reaction from public.feed_page('community', circ, null, 10, p)) is null, 'tapping the same reaction takes it back';

  -- 9. the feed page: community scope lists my community's posts newest first; a stranger gets nothing
  assert (select count(*) from public.feed_page('community', circ)) = 2, 'arif sees the community and public post (not the private one)';
  perform set_config('request.jwt.claims', json_build_object('sub', nus)::text, true);
  assert (select count(*) from public.feed_page('community', circ)) = 0, 'a stranger gets nothing for a community feed';
  assert (select count(*) from public.feed_page('public')) = 1, 'the public feed shows the public post';

  -- 10. three people reporting a post hides it; dismissing brings it back
  perform set_config('role', 'postgres', true);
  insert into public.circle_members (circle_id, user_id) values (circ, nus);
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.report_content('feed_post', p, 'spam');
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.report_content('feed_post', p, 'spam');
  assert (select status from public.feed_posts where id = p) = 'published', 'two reports do not hide it';
  perform set_config('request.jwt.claims', json_build_object('sub', nus)::text, true);
  perform public.report_content('feed_post', p, 'spam');
  assert (select status from public.feed_posts where id = p) = 'hidden', 'three reports hide it';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert not public.can_see_post(p), 'a hidden post is not seen';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert public.can_see_post(p), 'its author still sees it';

  -- 11. media: files must be in the author's own post folder; one video at most
  failed := false;
  begin perform public.attach_feed_media(p_pub, '[{"path":"x/y/0.jpg","kind":"photo"}]'::jsonb); exception when others then failed := true; end;
  assert failed, 'a path outside my post folder is refused';
  p_new := public.create_feed_post(circ, 'with a photo', 'community');
  perform public.attach_feed_media(p_new, jsonb_build_array(jsonb_build_object('path', mitu::text || '/' || p_new::text || '/0.jpg', 'kind', 'photo')));
  failed := false;
  begin perform public.attach_feed_media(p_new, jsonb_build_array(jsonb_build_object('path', mitu::text || '/' || p_new::text || '/1.jpg', 'kind', 'photo'))); exception when others then failed := true; end;
  assert failed, 'the file list can be set only once';
  -- the post is already published, so nothing can be attached again
  failed := false;
  begin perform public.attach_feed_media(p_pub, jsonb_build_array(jsonb_build_object('path', mitu::text || '/' || p_pub::text || '/0.jpg', 'kind', 'photo'))); exception when others then failed := true; end;
  assert failed, 'media cannot be attached after the scan has published the post';

  -- 12. deleting: the author can; a stranger cannot
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  failed := false;
  begin perform public.delete_feed_post(p_pub); exception when others then failed := true; end;
  assert failed, 'someone else cannot delete my post';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.delete_feed_post(p_pub);
  assert not public.can_see_post(p_pub), 'a deleted post is gone for everyone';
end $$;
rollback;
