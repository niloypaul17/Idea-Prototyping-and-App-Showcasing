-- Only nudity is blurred, nothing else. Such a post is never refused, everybody gets it, and its author cannot take the blur off.
begin;
do $$
declare mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test'); rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  p uuid; b text; failed boolean := false;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  p := public.create_feed_post(null, 'Something bare', 'public');
  update public.feed_posts set scan_tries = 1 where id = p;
  perform public.blur_post(p, 'abuse');
  assert (select not extras ? 'blur' from public.feed_posts where id = p), 'only nudity is blurred';
  perform public.blur_post(p, 'sexual');
  assert not exists (select 1 from public.notifications where user_id = mitu and title like '%blurred now'), 'the author is still waiting for the answer: no second message';
  perform public.publish_checked(p);
  begin update public.feed_posts set extras = '{}' where id = p; exception when others then failed := true; end;
  assert failed, 'the blur stays';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  assert (select f.status = 'published' and f.extras ->> 'blur' = 'sexual' from public.feed_page('public', p_post => p) f), 'others get it, with the reason';

  -- a story whose original shows it later stays up
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  p := public.create_story(null, '', 'public');
  b := mitu || '/' || p || '/0';
  perform public.attach_feed_media(p, jsonb_build_array(jsonb_build_object('kind', 'video', 'path', b || '.mp4', 'hd', b || '-hd.mov')));
  perform public.publish_checked(p);
  perform public.blur_post(p, 'violence'); perform public.blur_post(p, 'sexual'); perform public.blur_post(p, 'sexual');
  perform public.scan_answer(p, 'original', array[b || '-hd.mov'], true);
  assert (select status = 'published' and extras ->> 'blur' = 'sexual' and media -> 0 ? 'hd' from public.feed_posts where id = p), 'up, blurred, whole';
  assert (select count(*) from public.notifications where user_id = mitu and title = 'Your story is blurred now') = 1, 'told once';

  -- the AI was away the whole time: up and clear, but without the tick
  p := public.create_feed_post(null, 'Nobody read this', 'public');
  update public.feed_posts set scan_tries = 1 where id = p;
  perform public.publish_unread(p);
  assert (select status = 'published' and not extras ?| array['blur', 'checked'] from public.feed_posts where id = p), 'up, clear, no tick';
  assert not has_function_privilege('authenticated', 'public.publish_unread(uuid)', 'execute'), 'the app cannot call this either';
  assert not has_function_privilege('authenticated', 'public.blur_post(uuid,text)', 'execute'), 'the app cannot call it';
end $$;
rollback;
