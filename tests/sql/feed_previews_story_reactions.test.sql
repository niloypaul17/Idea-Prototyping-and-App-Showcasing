-- The small picture of a file, and reactions on stories (migration 20270111090000). ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  tanvir uuid := (select id from auth.users where email = 'tanvir.demo@haatmilao.test');
  circ uuid := gen_random_uuid();
  p uuid; p2 uuid; st uuid; base text; whole jsonb; bad jsonb; failed boolean; seen integer;
begin
  insert into public.circles (id, name) values (circ, 'Small pictures test');
  insert into public.circle_members (circle_id, user_id) values (circ, mitu), (circ, rafi);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  p := public.create_feed_post(circ, 'A photo', 'community');
  p2 := public.create_feed_post(circ, 'Another', 'community');
  base := mitu || '/' || p || '/';
  whole := jsonb_build_object('kind', 'photo', 'path', base || '0.jpg', 'hd', base || '0-hd.heic', 'low', base || '0-s.jpg', 'w', 1536, 'h', 2048);

  -- 1. only a small picture of this post, and only a size that can be one
  foreach bad in array array[whole || jsonb_build_object('low', mitu || '/' || p2 || '/0-s.jpg'), whole || jsonb_build_object('low', base || '0-s.svg'), whole || '{"low": null}',
                             whole || '{"w": 0}', whole || '{"w": "12<b>"}', whole || '{"h": 1.5}', whole - 'h', whole || '{"w": 123456}'] loop
    failed := false;
    begin perform public.attach_feed_media(p, jsonb_build_array(bad)); exception when others then failed := true; end;
    assert failed, 'refused: ' || bad::text;
  end loop;
  perform public.attach_feed_media(p, jsonb_build_array(whole || '{"note": "read me"}'));
  assert (select media -> 0 = whole from public.feed_posts where id = p), 'small picture and size are kept, nothing else';

  -- 2. it can be uploaded, and others open it once the post is up; the original only after it was read
  perform set_config('role', 'authenticated', true);
  insert into storage.objects (bucket_id, name) values ('feed-media', base || '0.jpg'), ('feed-media', base || '0-s.jpg'), ('feed-media', base || '0-hd.heic');
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  select count(*) into seen from storage.objects where bucket_id = 'feed-media' and name like base || '%';
  assert seen = 0, 'nothing before the check';
  perform set_config('role', 'postgres', true);
  perform public.hold_originals(p);
  perform public.set_feed_status(p, 'published', '');
  perform set_config('role', 'authenticated', true);
  select count(*) into seen from storage.objects where bucket_id = 'feed-media' and name like base || '%';
  assert seen = 2, 'the copy and the small picture, got ' || seen;
  perform set_config('role', 'postgres', true);
  perform public.settle_originals(p, jsonb_build_array(whole));
  assert (select media -> 0 = whole from public.feed_posts where id = p), 'the original joins, the rest stays';

  -- 3. a reaction on a story: I see mine, the author sees whose it is, nobody else sees any
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  st := public.create_story(circ, '', 'community');
  perform public.attach_feed_media(st, jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', mitu || '/' || st || '/0.jpg')));
  perform public.set_feed_status(st, 'published', '');
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  perform public.record_story_view(st);
  assert (select my_reaction is null from public.stories_list() where id = st), 'none yet';
  perform public.react_feed(st, 'care');
  assert (select my_reaction = 'care' from public.stories_list() where id = st), 'mine';
  assert not exists (select 1 from public.story_viewers(st)), 'not for others';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  assert (select reaction = 'care' and user_id = rafi from public.story_viewers(st)), 'the author sees who gave what';
  assert exists (select 1 from public.notifications where user_id = mitu and body like '% reacted to your story.' and link = '/'), 'the notice says story';

  -- 4. somebody outside the community cannot react to it, and not after a day
  perform set_config('request.jwt.claims', json_build_object('sub', tanvir, 'role', 'authenticated')::text, true);
  failed := false;
  begin perform public.react_feed(st, 'like'); exception when others then failed := true; end;
  assert failed, 'not mine to see';
  update public.feed_posts set expires_at = now() - interval '1 minute' where id = st;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  failed := false;
  begin perform public.react_feed(st, 'love'); exception when others then failed := true; end;
  assert failed, 'the story is over';
  assert not has_function_privilege('anon', 'public.stories_list(uuid)', 'execute') and not has_function_privilege('anon', 'public.story_viewers(uuid)', 'execute'), 'not for visitors';
end $$;
rollback;
