-- Test of pinned messages and the chat look (migration 20261213090000_tour_chat_look.sql).
-- One transaction, ROLLED BACK: nothing is kept.
-- Run: npx supabase db query --remote --yes -f tests/sql/tour_chat_look.test.sql  (no ERROR = pass)
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  today date := (now() at time zone 'Asia/Dhaka')::date;
  t1 uuid; code text; m1 uuid; failed boolean;
begin
  assert mitu is not null and rafi is not null and arif is not null, 'demo users missing';

  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  t1 := public.create_tour('Look test', 'Sajek', today + 3, today + 4, null, null, null, null);
  select invite_code into code from public.tours where id = t1;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_tour(code);

  -- a message to pin (inserted directly: the shape of the body does not matter here)
  insert into public.tour_messages (tour_id, author_id, kind, body) values (t1, mitu, 'text', 'x') returning id into m1;

  -- a member pins, and unpins
  perform public.pin_tour_message(m1, true);
  assert (select pinned_by from public.tour_messages where id = m1) = rafi, 'pin keeps who pinned';
  perform public.pin_tour_message(m1, false);
  assert (select pinned_at from public.tour_messages where id = m1) is null, 'unpin clears it';

  -- a member changes the look
  perform public.set_tour_chat_look(t1, 'dusk', '❤️');
  assert (select chat_bg = 'dusk' and chat_emoji = '❤️' from public.tours where id = t1), 'look saved';
  perform public.set_tour_chat_look(t1, null, null);
  assert (select chat_bg = 'dusk' and chat_emoji = '❤️' from public.tours where id = t1), 'nulls keep the look';
  failed := false;
  begin perform public.set_tour_chat_look(t1, 'purple', null); exception when others then failed := true; end;
  assert failed, 'unknown backgrounds are refused';

  -- an outsider can do neither
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  failed := false;
  begin perform public.pin_tour_message(m1, true); exception when others then failed := true; end;
  assert failed, 'outsiders cannot pin';
  failed := false;
  begin perform public.set_tour_chat_look(t1, 'sky', null); exception when others then failed := true; end;
  assert failed, 'outsiders cannot change the look';
end;
$$;

rollback;
