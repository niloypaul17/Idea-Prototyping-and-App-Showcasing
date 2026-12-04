-- Moderation test (migration 20261206100000_moderation.sql): report, block, hide and circle admin.
-- Setup runs as the database owner; every check runs as the normal signed-in role ("authenticated")
-- so row level security applies. One transaction, ROLLED BACK: nothing is kept.
-- Run: npx supabase db query --remote --yes -f tests/sql/moderation.test.sql (no output = all passed)
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  nusrat uuid := (select id from auth.users where email = 'nusrat.demo@haatmilao.test');
  c uuid := (select id from public.circles where code = 'AIUB26');
  other_circle uuid;
  rafi_post uuid;
  arif_post uuid;
  mitu_post uuid;
  chat_post uuid;
  msg uuid;
  err text;
  seen integer;
  stats json;
begin
  assert mitu is not null and rafi is not null and arif is not null and nusrat is not null, 'demo users missing';
  assert c is not null, 'AIUB26 circle missing';

  -- setup (owner): Nusrat is the only admin of AIUB26
  update public.circle_members set role = 'member' where circle_id = c;
  update public.circle_members set role = 'admin' where circle_id = c and user_id = nusrat;

  perform set_config('role', 'authenticated', true);

  -- Rafi and Arif each ask; Rafi's second ask gets a helper (Arif) and a chat message
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  rafi_post := public.create_post(c, 'ask', 'study', 'Need notes for a quiz', 'Send me cash first', null,
    'normal', 1, 15, '', 23.8201, 90.4201);
  chat_post := public.create_post(c, 'ask', 'study', 'Help with a lab report', '', null,
    'normal', 1, 15, '', 23.8202, 90.4202);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  arif_post := public.create_post(c, 'ask', 'campus', 'Borrow a calculator', '', null,
    'normal', 1, 15, '', 23.8203, 90.4203);
  perform public.accept_post(chat_post, 'browse');
  insert into public.messages (post_id, sender_id, body) values (chat_post, arif, 'I am on my way')
    returning id into msg;

  -- 1. Mitu reports Rafi's post: the report keeps the words she saw
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.report_content('post', rafi_post, 'scam', 'asks for cash');
  assert (select snapshot from public.reports where target_id = rafi_post and reporter_id = mitu)
    = E'Need notes for a quiz\nSend me cash first', 'the snapshot is the post text';

  -- 2. ...only once
  err := '';
  begin perform public.report_content('post', rafi_post, 'spam');
  exception when others then err := sqlerrm; end;
  assert err = 'You already reported this', 'one open report each: ' || err;

  -- 3. a chat she is not in can't be reported
  err := '';
  begin perform public.report_content('message', msg, 'harassment');
  exception when others then err := sqlerrm; end;
  assert err = 'You can only report what you can see', 'not her chat: ' || err;

  -- 4. an ordinary member is not an admin
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  err := '';
  begin perform * from public.admin_reports(c);
  exception when others then err := sqlerrm; end;
  assert err = 'Admins only', 'Arif can''t read reports: ' || err;
  err := '';
  begin perform public.handle_report('post', rafi_post, 'dismiss');
  exception when others then err := sqlerrm; end;
  assert err = 'Admins only', 'Arif can''t handle reports: ' || err;
  err := '';
  begin stats := public.circle_stats(c);
  exception when others then err := sqlerrm; end;
  assert err = 'Admins only', 'Arif can''t read circle numbers: ' || err;

  -- 5. Nusrat (circle admin) sees the report, grouped, without who sent it, and hides the post
  perform set_config('request.jwt.claims', json_build_object('sub', nusrat)::text, true);
  assert (select reports from public.admin_reports(c) where target_id = rafi_post) = 1, 'grouped report';
  perform public.handle_report('post', rafi_post, 'hide');
  assert (select count(*) from public.posts where id = rafi_post) = 0, 'hidden from the admin too';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert (select count(*) from public.posts where id = rafi_post) = 0, 'hidden from members';
  assert (select status from public.reports where target_id = rafi_post) = 'hidden', 'report closed';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert (select status from public.posts where id = rafi_post) = 'cancelled', 'author still sees it, closed';

  -- 6. the last admin can't step down or be removed
  perform set_config('request.jwt.claims', json_build_object('sub', nusrat)::text, true);
  err := '';
  begin perform public.set_member_role(c, nusrat, 'member');
  exception when others then err := sqlerrm; end;
  assert err = 'A circle needs at least one admin', 'last admin stays: ' || err;
  err := '';
  begin perform public.remove_member(c, nusrat);
  exception when others then err := sqlerrm; end;
  assert err = 'A circle needs at least one admin', 'last admin can''t be removed: ' || err;
  -- making Mitu an admin works, then Nusrat may step down
  perform public.set_member_role(c, mitu, 'admin');
  perform public.set_member_role(c, nusrat, 'member');
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert (public.my_admin_status()::jsonb)->'circles' @> to_jsonb(array[c]), 'Mitu is now an admin';

  -- 7. circle numbers for an admin
  stats := public.circle_stats(c);
  assert (stats->>'members')::int >= 4, 'members counted';

  -- 8. announcements: members read them, others don't
  perform public.post_announcement(c, 'Library closes at 6 today');
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert (select count(*) from public.circle_announcements where circle_id = c) >= 1, 'members read it';
  other_circle := public.create_circle('Moderation test circle', 'club');
  perform public.post_announcement(other_circle, 'Only for this club');
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert (select count(*) from public.circle_announcements where circle_id = other_circle) = 0,
    'not a member: no announcement';

  -- 9. Mitu blocks Arif: neither sees the other's posts, and Arif can't help her
  mitu_post := public.create_post(c, 'ask', 'campus', 'Carry a parcel to the gate', '', null,
    'normal', 1, 15, '', 23.8204, 90.4204);
  perform public.block_user(arif);
  assert (select count(*) from public.posts where id = arif_post) = 0, 'Mitu no longer sees Arif';
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  assert (select count(*) from public.posts where id = mitu_post) = 0, 'Arif no longer sees Mitu';
  err := '';
  begin perform public.accept_post(mitu_post, 'nearby');
  exception when others then err := sqlerrm; end;
  assert err = 'You can''t help this person', 'blocked pair can''t match: ' || err;
  -- Arif can't see Mitu's block list
  select count(*) into seen from public.blocks;
  assert seen = 0, 'blocks are private';

  -- 10. main admins are known by their email
  perform set_config('request.jwt.claims',
    json_build_object('sub', mitu, 'email', 'arnob.admin@haatmilao.test')::text, true);
  assert public.is_app_admin(), 'demo main admin';
  perform set_config('request.jwt.claims',
    json_build_object('sub', mitu, 'email', 'mitu.demo@haatmilao.test')::text, true);
  assert not public.is_app_admin(), 'an ordinary member is not';
end;
$$;

rollback;
