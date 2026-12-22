-- Test of leave_tour / delete_tour (migration 20261231090000_leave_delete_tour.sql). ROLLED BACK.
-- Run: npx supabase db query --linked --yes -f tests/sql/leave_delete_tour.test.sql  (no ERROR = pass)
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  today date := (now() at time zone 'Asia/Dhaka')::date;
  t1 uuid; t2 uuid; code text; failed boolean; r text;
begin
  assert mitu is not null and rafi is not null, 'demo users missing';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  t1 := public.create_tour('Leave trip', 'Sylhet', today + 1, today + 2, null, null, null, null);
  select invite_code into code from public.tours where id = t1;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_tour(code);
  r := public.leave_tour(t1);
  assert r = 'left' and not exists (select 1 from public.tour_members where tour_id = t1 and user_id = rafi), 'member left';
  perform public.join_tour(code);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  r := public.leave_tour(t1);
  assert r = 'left', 'admin left';
  assert (select role from public.tour_members where tour_id = t1 and user_id = rafi) = 'owner', 'admin role handed over';
  assert (select created_by from public.tours where id = t1) = rafi, 'tour owner updated';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  r := public.leave_tour(t1);
  assert r = 'deleted' and not exists (select 1 from public.tours where id = t1), 'last one out ends the group';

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
