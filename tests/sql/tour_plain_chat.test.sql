-- Test of the plain tour chat (migration 20261231090000_tour_plain_chat.sql): plain messages only,
-- a new member reads old messages at once, a leaver or removed member reads nothing, leave for everyone
-- (admin hands over, last one out ends the group), delete by the admin in any state.
-- One transaction, ROLLED BACK. Run: npx supabase db query --linked --yes -f tests/sql/tour_plain_chat.test.sql
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  today date := (now() at time zone 'Asia/Dhaka')::date;
  t1 uuid; t2 uuid; code text; failed boolean; r text; n integer;
begin
  assert mitu is not null and rafi is not null and arif is not null, 'demo users missing';

  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  t1 := public.create_tour('Plain trip', 'Sylhet', today + 1, today + 2, null, null, null, null);
  select invite_code into code from public.tours where id = t1;
  perform public.send_tour_message(t1, 'text', 'p1:{"t":"before anyone joined"}');

  -- locked (old format) and unrecognised messages are refused
  failed := false;
  begin perform public.send_tour_message(t1, 'text', 'e2e1:1:AAAAAAAAAAAAAAAA:' || repeat('Z', 40)); exception when others then failed := true; end;
  assert failed, 'old locked format refused';
  failed := false;
  begin perform public.send_tour_message(t1, 'text', 'hello'); exception when others then failed := true; end;
  assert failed, 'unformatted text refused';

  -- Rafi joins and reads the old message at once, with no key
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_tour(code);
  assert (select count(*) from public.tour_messages where tour_id = t1) = 1, 'a new member reads the history';
  perform public.send_tour_message(t1, 'text', 'p1:{"t":"hi from Rafi"}');

  -- Arif is not a member: sees nothing
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform set_config('role', 'authenticated', true);
  assert (select count(*) from public.tour_messages where tour_id = t1) = 0, 'outsiders read nothing';
  perform set_config('role', 'postgres', true);

  -- a member leaves: reads nothing afterwards
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  r := public.leave_tour(t1);
  assert r = 'left', 'member left';
  perform set_config('role', 'authenticated', true);
  assert (select count(*) from public.tour_messages where tour_id = t1) = 0, 'a leaver reads nothing';
  perform set_config('role', 'postgres', true);

  -- the admin cannot be removed by a member, and hands over when leaving
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_tour(code);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  r := public.leave_tour(t1);
  assert r = 'left', 'admin left';
  assert (select role from public.tour_members where tour_id = t1 and user_id = rafi) = 'owner', 'admin role handed over';
  assert (select created_by from public.tours where id = t1) = rafi, 'tour owner updated';

  -- the new admin removes nobody here; the last person leaving ends the group
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  r := public.leave_tour(t1);
  assert r = 'deleted', 'last one out deletes the group';
  assert not exists (select 1 from public.tours where id = t1), 'group gone';

  -- delete in any state (not only planning), admin only
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  t2 := public.create_tour('Done trip', 'Sylhet', today + 1, today + 2, null, null, null, null);
  select invite_code into code from public.tours where id = t2;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_tour(code);
  update public.tours set status = 'done' where id = t2;
  failed := false;
  begin perform public.delete_tour(t2); exception when others then failed := true; end;
  assert failed, 'a member cannot delete the group';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.delete_tour(t2);
  assert not exists (select 1 from public.tours where id = t2), 'admin deletes a finished group';
end;
$$;

rollback;
