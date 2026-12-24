-- Test of private chats and the recovery code (migration 20270103090000_private_chat.sql). ROLLED BACK.
-- Run: npx supabase db query --linked --yes -f tests/sql/private_chat.test.sql  (no ERROR = pass)
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  third uuid := (select p.id from public.profiles p where p.id not in (mitu, rafi) limit 1);
  body text := 'e2e1:1:AAAAAAAAAAAAAAAA:' || repeat('A', 40);
  pub text := repeat('A', 88);
  chat uuid; msg uuid; failed boolean; why text; r record; dev uuid := gen_random_uuid(); bak uuid := gen_random_uuid(); i integer;
begin
  assert mitu is not null and rafi is not null and third is not null, 'demo users missing';
  delete from public.handshake_links where a_id = least(mitu, rafi) and b_id = greatest(mitu, rafi);
  delete from public.blocks where blocker_id in (mitu, rafi) and blocked_id in (mitu, rafi);
  delete from public.tours where direct_key = least(mitu, rafi)::text || ':' || greatest(mitu, rafi)::text;

  -- only after a handshake
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  failed := false; begin perform public.open_direct(rafi); exception when others then failed := true; end;
  assert failed, 'no chat without a handshake';
  insert into public.handshake_links (a_id, b_id, requested_by, status) values (least(mitu, rafi), greatest(mitu, rafi), mitu, 'pending');
  failed := false; begin perform public.open_direct(rafi); exception when others then failed := true; end;
  assert failed, 'a handshake that waits is not enough';
  update public.handshake_links set status = 'accepted' where a_id = least(mitu, rafi) and b_id = greatest(mitu, rafi);
  chat := public.open_direct(rafi);
  assert (select count(*) from public.tour_members where tour_id = chat and role = 'member') = 2, 'two plain members';
  assert (select created_by is null and event_type = 'direct' from public.tours where id = chat), 'nobody owns it';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert public.open_direct(mitu) = chat, 'one chat for each pair';

  -- writing, unread, one notification without the words
  update public.tours set key_version = 1 where id = chat;
  update public.tour_members set last_read_at = now() - interval '1 minute' where tour_id = chat;
  msg := public.send_tour_message(chat, 'text', body);
  perform public.send_tour_message(chat, 'text', body);
  perform public.send_tour_message(p_tour => chat, p_kind => 'text', p_body => body, p_silent => true);
  assert (select count(*) from public.notifications where user_id = mitu and link = '/messages/' || chat) = 1, 'one notification a chat';
  assert (select n.body = 'New message' from public.notifications n where n.user_id = mitu and n.link = '/messages/' || chat), 'never the words';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  select * into r from public.my_chats(chat);
  assert r.unread = 2 and r.other_id = rafi and r.can_write and not r.last_mine, 'two unread: a silent one is not counted';
  i := public.unread_chats();
  assert i >= 1, 'the badge counts it';
  perform public.mark_chat_read(chat);
  assert (select unread from public.my_chats(chat)) = 0 and public.unread_chats() = i - 1, 'read';
  assert not exists (select 1 from public.notifications where user_id = mitu and link = '/messages/' || chat), 'the notification goes with it';

  -- mute and archive are mine only
  perform public.set_chat_prefs(chat, true, true);
  assert (select muted and archived from public.my_chats(chat)), 'muted and archived';
  perform public.set_chat_prefs(chat, null, false);
  assert (select muted and not archived from public.my_chats(chat)), 'null keeps the other one';
  perform public.set_chat_prefs(p_tour => chat, p_pinned => true);
  assert (select pinned_at is not null and muted from public.my_chats(chat)), 'pinned, still muted';
  perform public.set_chat_prefs(p_tour => chat, p_muted => null, p_archived => null); -- how the older app calls it
  assert (select pinned_at is not null from public.my_chats(chat)), 'the older app does not unpin';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert (select not muted and pinned_at is null from public.my_chats(chat)), 'the other person does not see it';
  perform public.send_tour_message(chat, 'text', body);
  assert not exists (select 1 from public.notifications where user_id = mitu and link = '/messages/' || chat), 'muted: not told';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.set_chat_prefs(p_tour => chat, p_pinned => false);
  assert (select pinned_at is null and muted from public.my_chats(chat)), 'unpinned';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);

  -- no way in, no way to delete the other's words, no AI, no leaving
  failed := false; begin perform public.join_tour((select invite_code from public.tours where id = chat)); exception when others then failed := true; end;
  assert failed, 'no invite code';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  failed := false; begin perform public.delete_tour_message(msg); exception when others then failed := true; end;
  assert failed, 'only the author unsends';
  failed := false; begin perform public.leave_tour(chat); exception when others then failed := sqlerrm = 'Archive this chat instead'; end;
  assert failed, 'nobody leaves';
  failed := false; begin perform public.delete_tour(chat); exception when others then failed := true; end;
  assert failed, 'nobody deletes it for both';
  failed := false; begin insert into public.tour_messages (tour_id, kind, body) values (chat, 'ai', 'hi'); exception when others then failed := true; end;
  assert failed, 'no AI here';

  -- a third person, with the real access rules
  perform set_config('request.jwt.claims', json_build_object('sub', third)::text, true);
  execute 'set local role authenticated';
  assert not exists (select 1 from public.tour_messages where tour_id = chat), 'a third person reads nothing';
  assert not exists (select 1 from public.tours where id = chat), 'nor sees that it exists';
  assert not exists (select 1 from public.my_chats(chat)), 'nor lists it';
  failed := false; begin perform public.send_tour_message(chat, 'text', body); exception when others then failed := true; end;
  assert failed, 'nor writes';
  failed := false; begin perform public.set_chat_prefs(chat, true); exception when others then failed := true; end;
  assert failed, 'nor mutes';
  failed := false; begin insert into public.hidden_messages (message_id) values (msg); exception when others then failed := true; end;
  assert failed, 'nor hides';
  assert not public.tour_folder_writer(chat::text || '/x.bin'), 'nor uploads';

  -- Mitu hides one for herself, and cannot walk out by hand
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  insert into public.hidden_messages (message_id) values (msg);
  assert public.tour_folder_writer(chat::text || '/x.bin'), 'Mitu may upload';
  delete from public.tour_members where tour_id = chat and user_id = mitu;
  update public.tours set title = 'Mine now' where id = chat;
  delete from public.tours where id = chat;
  execute 'reset role';
  assert (select count(*) from public.tour_members where tour_id = chat) = 2 and (select title from public.tours where id = chat) = 'Private chat', 'unchanged';

  -- blocked, then the handshake removed: reading stays, writing stops
  insert into public.blocks (blocker_id, blocked_id) values (rafi, mitu);
  failed := false; begin perform public.send_tour_message(chat, 'text', body); exception when others then failed := true; end;
  assert failed, 'blocked: no writing';
  delete from public.blocks where blocker_id = rafi and blocked_id = mitu;
  perform public.send_tour_message(chat, 'text', body);
  perform public.remove_handshake(rafi);
  failed := false; begin perform public.send_tour_message(chat, 'text', body); exception when others then failed := true; end;
  assert failed, 'no handshake: no writing';
  assert not public.tour_folder_writer(chat::text || '/x.bin'), 'nor uploading';
  assert (select not can_write from public.my_chats(chat)) and public.open_direct(rafi) = chat, 'but it still opens';

  -- recovery code: one backup, not counted as a device, and the sender's key is kept
  perform public.save_key_backup(gen_random_uuid(), pub, repeat('A', 24), repeat('A', 200));
  perform public.save_key_backup(bak, pub, repeat('A', 24), repeat('A', 200));
  assert (select count(*) from public.device_keys where user_id = mitu and is_backup) = 1, 'a new code replaces the old one';
  for i in 1..9 loop
    dev := gen_random_uuid();
    perform public.register_device_key(dev, pub);
    update public.device_keys set created_at = now() - (20 - i) * interval '1 hour' where id = dev;
  end loop;
  assert (select count(*) from public.device_keys where user_id = mitu and not is_backup) <= 8
     and exists (select 1 from public.device_keys where id = bak), 'eight devices, and the backup stays';
  perform public.share_tour_key(chat, dev, jsonb_build_array(jsonb_build_object('version', 1, 'device_id', bak, 'wrapped', repeat('A', 60))));
  delete from public.device_keys where id = dev;
  assert (select sender_key = pub and wrapped_by is null from public.tour_keys where tour_id = chat and device_id = bak), 'opens after the sender changed phones';
  -- a key that lost its sender before this migration is shared again; a good one is never overwritten
  dev := gen_random_uuid();
  perform public.register_device_key(dev, pub);
  assert public.share_tour_key(chat, dev, jsonb_build_array(jsonb_build_object('version', 1, 'device_id', bak, 'wrapped', repeat('B', 60)))) = 0, 'not overwritten';
  update public.tour_keys set sender_key = null where tour_id = chat and device_id = bak;
  assert exists (select 1 from public.tour_key_missing(chat) where device_id = bak), 'counts as missing';
  assert public.share_tour_key(chat, dev, jsonb_build_array(jsonb_build_object('version', 1, 'device_id', bak, 'wrapped', repeat('B', 60)))) = 1, 'shared again';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  execute 'set local role authenticated';
  assert not exists (select 1 from public.key_backups where user_id = mitu), 'nobody else gets my locked backup';
  execute 'reset role';
end;
$$;
rollback;
