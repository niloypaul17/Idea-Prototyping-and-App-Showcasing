-- Originals join a post after they are read, and the sound and fit choices (migration 20270110090000). ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  circ uuid := gen_random_uuid();
  p uuid; base text; whole jsonb; seen integer; locked boolean := false;
begin
  insert into public.circles (id, name) values (circ, 'Fast check test');
  insert into public.circle_members (circle_id, user_id) values (circ, mitu), (circ, rafi);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  p := public.create_feed_post(circ, 'Two photos', 'community');
  base := mitu || '/' || p || '/';
  whole := jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', base || '0.jpg', 'hd', base || '0-hd.heic'), jsonb_build_object('kind', 'photo', 'path', base || '1.jpg'));
  perform public.attach_feed_media(p, whole);
  insert into storage.objects (bucket_id, name) values ('feed-media', base || '0.jpg'), ('feed-media', base || '0-hd.heic'), ('feed-media', base || '1.jpg'), ('feed-media', base || '7.jpg');

  -- 1. sound and fit: only the known values are kept
  perform public.set_post_extras(p, '{"mute": true, "fit": "whole", "look": "kite"}', '{}');
  assert (select extras ->> 'mute' = 'true' and extras ->> 'fit' = 'whole' and extras ->> 'look' = 'kite' from public.feed_posts where id = p), 'sound, fit and look';
  assert public.clean_studio('{"mute": "yes", "fit": "<b>"}', 1) = '{}'::jsonb, 'unknown values are dropped';

  -- 2. published without the original: others open the copies only, not a file that is not in the post
  perform public.start_feed_scan(p, mitu); -- as in real life: from here on the post is locked for its author
  begin update public.feed_posts set media = '[]' where id = p; exception when others then locked := true; end;
  assert locked, 'no other file can be put in while it is checked';
  perform public.hold_originals(p);
  locked := false;
  begin update public.feed_posts set media = '[]' where id = p; exception when others then locked := true; end;
  assert locked, 'and it is locked again after the checker took the original off';
  perform public.set_feed_status(p, 'published', '');
  assert (select media = jsonb_build_array((whole -> 0) - 'hd', whole -> 1) from public.feed_posts where id = p), 'the original is off the post';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into seen from storage.objects where bucket_id = 'feed-media' and name like base || '%';
  assert seen = 2, 'two copies can be opened, got ' || seen;
  perform set_config('role', 'postgres', true);

  -- 3. other files than those of the post are refused; the right ones come back and can be opened
  perform public.settle_originals(p, jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', base || '7.jpg')));
  assert (select media -> 0 ->> 'path' = base || '0.jpg' from public.feed_posts where id = p), 'not changed into another file';
  perform public.settle_originals(p, whole);
  assert (select media = whole from public.feed_posts where id = p), 'the original is on the post';
  perform set_config('role', 'authenticated', true);
  select count(*) into seen from storage.objects where bucket_id = 'feed-media' and name like base || '%';
  assert seen = 3, 'the original can be opened now, got ' || seen;
  perform set_config('role', 'postgres', true);

  -- 4. a bad original takes the post down; a phone cannot call any of this
  perform public.settle_originals(p, null, 'Not allowed');
  assert (select status = 'rejected' and reject_reason = 'Not allowed' from public.feed_posts where id = p), 'taken down';
  assert not has_function_privilege('authenticated', 'public.settle_originals(uuid,jsonb,text)', 'execute') and not has_function_privilege('authenticated', 'public.hold_originals(uuid)', 'execute')
     and not has_function_privilege('anon', 'public.clean_studio(jsonb,integer)', 'execute'), 'inner functions are closed';
end $$;
rollback;
