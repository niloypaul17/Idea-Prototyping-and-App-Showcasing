-- Test of game comments and the to-let chat + call button (migrations 20261227090000 and 20261227091000). ROLLED BACK.
-- Run: npx supabase db query --remote --yes -f tests/sql/game_comments_to_let.test.sql (no ERROR = pass)
begin;
do $$
declare
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  g uuid := gen_random_uuid(); c uuid; l uuid; l2 uuid; a uuid; failed boolean; n integer; ph text;
begin
  perform set_config('role', 'postgres', true);
  insert into public.hub_games (id, owner_id, title, status, platforms, genre, tags, version, theme)
    values (g, arif, 'Comment test', 'approved', array['web'], 'other', '{}', '1.0', '{"bg":"#101820","accent":"#ff7a00"}');

  -- comments: write, read, the 20 second gap, links refused, delete rights
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  c := public.comment_game(g, 'Fun game, I got to level 4');
  failed := false;
  begin perform public.comment_game(g, 'again too fast'); exception when others then failed := true; end;
  assert failed, 'two comments within 20 seconds are refused';
  update public.hub_comments set created_at = now() - interval '1 minute' where id = c;
  failed := false;
  begin perform public.comment_game(g, 'see https://evil.example.com/x'); exception when others then failed := true; end;
  assert failed, 'a link to an unknown site is refused';
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.hub_comments where game_id = g;
  perform set_config('role', 'postgres', true);
  assert n = 1, 'a signed-in member reads the comment';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  failed := false;
  begin perform public.delete_comment(c); exception when others then failed := true; end;
  assert failed, 'a stranger cannot delete someone else''s comment';
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.delete_comment(c); -- the game's owner can
  assert (select count(*) from public.hub_comments where game_id = g) = 0, 'the game owner deletes a comment';

  -- to-let: a poster with the box ticked, one without
  perform set_config('role', 'postgres', true);
  insert into public.profile_private (user_id, birth_date, phone, terms_version) values (arif, '2000-01-01', '+8801711111111', '2026-12-07') on conflict (user_id) do update set phone = '+8801711111111';
  l := gen_random_uuid(); l2 := gen_random_uuid();
  insert into public.listings (id, kind, title, poster_id, show_phone) values (l, 'to_let', 'Room with phone', arif, true);
  insert into public.listings (id, kind, title, poster_id, show_phone) values (l2, 'to_let', 'Room without phone', arif, false);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert public.listing_phone(l) = '+8801711111111', 'the number is returned when the poster ticked the box';
  assert public.listing_phone(l2) is null, 'no number when the box is not ticked';
  failed := false;
  begin insert into public.listings (kind, title, poster_id, show_phone) values ('job', 'Job with phone', arif, true); exception when others then failed := true; end;
  assert failed, 'only to-let ads can show a phone';
  for n in 1..19 loop perform public.listing_phone(l); end loop;
  failed := false;
  begin perform public.listing_phone(l); exception when others then failed := true; end;
  assert failed, 'the 21st number request in an hour is refused';

  -- chat: only the two people in the enquiry
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  a := public.apply_to_listing(l2, 'Is it still free?');
  perform public.send_listing_message(a, 'I can come on Friday');
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.send_listing_message(a, 'Friday is fine');
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.application_messages where application_id = a;
  perform set_config('role', 'postgres', true);
  assert n = 2, 'the poster reads both messages';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.application_messages where application_id = a;
  perform set_config('role', 'postgres', true);
  assert n = 0, 'a stranger reads nothing';
  failed := false;
  begin perform public.send_listing_message(a, 'hello'); exception when others then failed := true; end;
  assert failed, 'a stranger cannot write in the chat';
end;
$$;
rollback;
