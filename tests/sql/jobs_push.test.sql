-- Test of the job queue and of notifications that reach the device (migration 20270112090000). ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  adm uuid := (select id from auth.users where email = 'admin.one@haatmilao.test');
  circ uuid := gen_random_uuid();
  j public.jobs; n integer; failed boolean; p uuid; q uuid; i integer; w double precision; ap uuid; l uuid; ev uuid;
begin
  perform set_config('role', 'postgres', true);
  delete from public.jobs; delete from public.notifications;
  insert into public.circles (id, name) values (circ, 'Push test');
  insert into public.circle_members (circle_id, user_id) values (circ, mitu), (circ, rafi), (circ, arif);

  insert into public.notifications (user_id, kind, title, link) values (mitu, 'like', 'New reaction', '/');
  assert (select count(*) from public.jobs) = 0, 'no device, no job';
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values ('https://push.example/m', mitu, 'k', 'a'), ('https://push.example/f', arif, 'k', 'a');
  delete from public.notifications;
  -- a notification makes exactly one push job, whoever wrote it
  insert into public.notifications (user_id, kind, title, body, link) values (mitu, 'like', 'New reaction', 'x', '/');
  assert (select count(*) from public.jobs where kind = 'push') = 1, 'a push job';
  select * into j from public.take_jobs(10);
  assert j.id is not null and j.tries = 1 and j.leased_until > now(), 'taken with a lease';
  assert (select count(*) from public.take_jobs(10)) = 0, 'nobody else gets it meanwhile';
  -- given back unfinished: free again and not counted as a try
  perform public.release_jobs(array[j.id]);
  select * into j from public.take_jobs(10);
  assert j.tries = 1, 'giving back costs no try';
  -- a lease that ran out comes back by itself
  update public.jobs set leased_until = now() - interval '1 second' where id = j.id;
  select * into j from public.take_jobs(10);
  assert j.tries = 2, 'an expired lease returns';
  update public.jobs set tries = 1 where id = j.id;
  -- growing waits, then the dead-letter queue
  for i in 1..5 loop
    perform public.fail_job(j.id, 'no answer');
    select * into j from public.jobs where id = j.id;
    w := extract(epoch from j.run_after - now()) / 60;
    assert w between power(2, i - 1) and power(2, i - 1) * 1.5, format('wait %s is %s min', i, w);
    assert j.dead_at is null, 'not dead yet';
    update public.jobs set run_after = now() where id = j.id;
    select * into j from public.take_jobs(10);
  end loop;
  perform public.fail_job(j.id, 'no answer');
  assert (select dead_at is not null and last_error = 'no answer' from public.jobs where id = j.id), 'dead after the last try';
  assert (select count(*) from public.take_jobs(10)) = 0, 'a dead job is not taken';
  -- admins see it, others do not
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'email', 'mitu.demo@haatmilao.test')::text, true);
  failed := false; begin perform public.admin_dead_jobs(); exception when others then failed := true; end;
  assert failed, 'only admins see dead jobs';
  perform set_config('role', 'authenticated', true);
  failed := false; begin perform 1 from public.jobs; exception when others then failed := true; end;
  assert failed, 'nobody reads the queue';
  failed := false; begin perform public.take_jobs(1); exception when others then failed := true; end;
  assert failed, 'nobody takes jobs';
  failed := false; begin perform public.worker_ok('x'); exception when others then failed := true; end;
  assert failed, 'nobody asks about the secret';
  perform set_config('role', 'postgres', true);
  insert into public.app_admins (email) values ('admin.one@haatmilao.test') on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'email', 'admin.one@haatmilao.test')::text, true);
  assert (select count(*) from public.admin_dead_jobs()) = 1, 'admins see it';
  perform public.admin_dead_job(j.id, 'retry');
  assert (select dead_at is null and tries = 0 from public.jobs where id = j.id), 'tried again';
  update public.jobs set dead_at = now() where id = j.id;
  perform public.admin_dead_job(j.id, 'delete');
  assert not exists (select 1 from public.jobs where id = j.id), 'deleted';
  assert public.worker_ok((select value from public.app_secrets where name = 'worker')) and not public.worker_ok('x') and not public.worker_ok(null), 'the secret';

  -- the Edge Functions' own role can do its work (it gets nothing by itself on the live project)
  insert into public.notifications (user_id, kind, title, link) values (mitu, 'share', 'Your post was shared', '/');
  perform set_config('role', 'service_role', true);
  assert (select count(*) from public.notifications where user_id = mitu) >= 1 and (select count(*) from public.push_subscriptions) >= 1, 'the worker reads';
  update public.notifications set pushed_at = now() where user_id = mitu;
  delete from public.push_subscriptions where endpoint = 'https://push.example/none';
  insert into public.ai_requests (user_id, input, input_hash, provider, ok) values (mitu, 'x', 'x', 'test', true);
  perform status from public.feed_posts limit 1;
  perform * from public.take_jobs(1);
  assert public.worker_ok('x') is false, 'asks about the secret';
  perform set_config('role', 'postgres', true);
  -- devices belong to whoever is signed in
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.save_push_device('https://push.example/a', 'k', 'a', 'en');
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.save_push_device('https://push.example/a', 'k2', 'a2', 'bn');
  assert (select user_id = rafi and p256dh = 'k2' and lang = 'bn' from public.push_subscriptions where endpoint = 'https://push.example/a'), 'the device moved';
  for i in 1..12 loop perform public.save_push_device('https://push.example/n' || i, 'k', 'a', 'en'); end loop;
  assert (select count(*) from public.push_subscriptions where user_id = rafi) = 10, 'ten devices at most';

  -- a switch per kind: the list keeps the line, the device stays quiet
  delete from public.jobs;
  perform public.set_notification_off(array['like']);
  insert into public.notifications (user_id, kind, title, link) values (rafi, 'like', 'New reaction', '/');
  assert (select count(*) from public.jobs) = 0, 'switched off';
  insert into public.notifications (user_id, kind, title, link) values (rafi, 'share', 'Your post was shared', '/');
  assert (select count(*) from public.jobs) = 1, 'others still come';
  failed := false; begin perform public.set_notification_off(array['nonsense']); exception when others then failed := true; end;
  assert failed, 'only known kinds';

  -- likes of one post: one push an hour, the line counts on
  delete from public.jobs; delete from public.notifications;
  insert into public.feed_posts (author_id, circle_id, body, status, audience) values (mitu, circ, 'hello there', 'published', 'community') returning id into p;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  insert into public.feed_reactions (post_id, user_id, kind) values (p, rafi, 'like');
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  insert into public.feed_reactions (post_id, user_id, kind) values (p, arif, 'like');
  assert (select count(*) from public.notifications where user_id = mitu and kind = 'like') = 1, 'one line';
  assert (select body from public.notifications where user_id = mitu and kind = 'like') = 'Arif Chowdhury and 1 other reacted to your post.', 'with the number of the others';
  assert (select count(*) from public.jobs) = 1, 'one push';

  -- somebody commented before me: they hear that I answered; the author hears it once
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.comment_feed(p, 'first');
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.comment_feed(p, 'second');
  assert (select count(*) from public.notifications where user_id = rafi and kind = 'feed_comment' and title = 'New reply') = 1, 'the earlier writer hears about it';
  assert not exists (select 1 from public.notifications where user_id = mitu and title = 'New reply'), 'not the author twice';

  -- blocked people never trigger one
  insert into public.blocks (blocker_id, blocked_id) values (mitu, arif);
  select count(*) into n from public.notifications where user_id = mitu;
  insert into public.notifications (user_id, kind, title, link) values (mitu, 'mention', 'Arif mentioned you', '/');
  assert (select count(*) from public.notifications where user_id = mitu) = n, 'nothing from a blocked person';
  delete from public.blocks where blocker_id = mitu;

  -- help: offered, stepped back, accepted again, finished
  delete from public.notifications;
  insert into public.posts (author_id, circle_id, type, category, title, credits, approx_lat, approx_lng, requester_id)
    values (mitu, circ, 'ask', 'campus', 'Carry a box', 1, 23.8, 90.4, mitu) returning id into q;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.accept_post(q);
  assert exists (select 1 from public.notifications where user_id = mitu and kind = 'help' and title = 'Someone will help you' and link = '/post/' || q), 'the asker hears it';
  perform public.cancel_post(q);
  assert exists (select 1 from public.notifications where user_id = mitu and title = 'Your helper stepped back'), 'and when the helper leaves';
  perform public.accept_post(q);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  update public.posts set status = 'done', done_at = now() where id = q;
  assert exists (select 1 from public.notifications where user_id = rafi and title = 'Help finished'), 'the helper hears the end';

  -- people
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.request_handshake(arif);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.respond_handshake(rafi, true);
  assert exists (select 1 from public.notifications where user_id = rafi and title = 'Handshake accepted' and body = 'Arif Chowdhury shook hands with you.'), 'handshake accepted';

  -- games: approved
  insert into public.hub_games (owner_id, title, status) values (rafi, 'Jar', 'pending');
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'email', 'admin.one@haatmilao.test')::text, true);
  perform public.admin_review_game((select id from public.hub_games where owner_id = rafi and title = 'Jar'), 'approve');
  assert exists (select 1 from public.notifications where user_id = rafi and kind = 'game' and title = 'Your game is live'), 'game approved';

  -- events: a day and an hour before, each once
  insert into public.tours (created_by, event_type, title, start_date, end_date, meet_at, invite_code)
    values (mitu, 'party', 'Rooftop', (now() at time zone 'Asia/Dhaka')::date + 1, (now() at time zone 'Asia/Dhaka')::date + 1, now() + interval '40 minutes', 'PUSHTST1') returning id into ev;
  insert into public.tour_members (tour_id, user_id, role) values (ev, mitu, 'owner'), (ev, rafi, 'member');
  perform public.event_reminders(0); perform public.event_reminders(0);
  assert (select count(*) from public.notifications where user_id = rafi and kind = 'event_soon' and title = 'Tomorrow: Rooftop') = 1, 'tomorrow, once';
  assert (select count(*) from public.notifications where user_id = rafi and kind = 'event_soon' and title = 'In 1 hour: Rooftop') = 1, 'in an hour, once';

  -- the test button
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  for i in 1..5 loop perform public.send_test_push(); end loop;
  failed := false; begin perform public.send_test_push(); exception when others then failed := true; end;
  assert failed, 'five tests an hour';
end $$;
rollback;
