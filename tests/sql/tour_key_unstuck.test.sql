-- Test of request_tour_key_rotation (migration 20261223090000). ROLLED BACK. No ERROR = pass.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  t uuid; outsider boolean := false;
begin
  perform set_config('role', 'postgres', true);
  select tour_id into t from public.tour_members where user_id = mitu limit 1;
  if t is null then raise notice 'no tour for the demo user: skipped'; return; end if;
  update public.tours set key_version = greatest(key_version, 1), key_rotate = false where id = t;
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.request_tour_key_rotation(t);
  assert (select key_rotate from public.tours where id = t), 'a member can ask for a new key';
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid())::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform public.request_tour_key_rotation(t); exception when others then outsider := true; end;
  assert outsider, 'a non-member is refused';
end $$;
rollback;
