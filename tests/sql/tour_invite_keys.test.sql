-- Test of set_tour_invite and the leave trigger (migration 20261224100000). ROLLED BACK. No ERROR = pass.
-- Run after the migration is applied: npx supabase db query --remote --yes -f tests/sql/tour_invite_keys.test.sql
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  stranger uuid := gen_random_uuid();
  t uuid; ok boolean; refused boolean := false; n integer;
  secret_a text := repeat('A', 68);
  secret_b text := repeat('B', 68);
  locked text := repeat('C', 68);
begin
  perform set_config('role', 'postgres', true);
  select tour_id into t from public.tour_members where user_id = mitu limit 1;
  if t is null then raise notice 'no tour for the demo user: skipped'; return; end if;
  update public.tours set key_version = greatest(key_version, 1), key_rotate = false,
    invite_secret_enc = null, invite_secret_version = null where id = t;
  delete from public.tour_invite_keys where tour_id = t;

  -- a member stores the secret and a locked key
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform set_config('role', 'authenticated', true);
  ok := public.set_tour_invite(t, 1, secret_a, jsonb_build_array(jsonb_build_object('version', 1, 'wrapped', locked)));
  assert ok, 'the first member sets the secret';
  assert (select count(*) from public.tour_invite_keys where tour_id = t) = 1, 'the locked key is stored';
  assert (select invite_secret_enc from public.tours where id = t) = secret_a, 'members can read the locked secret';

  -- a different locked secret is not accepted (the app reads the stored one and retries)
  ok := public.set_tour_invite(t, 1, secret_b, jsonb_build_array(jsonb_build_object('version', 1, 'wrapped', locked)));
  assert not ok, 'a different secret is refused';

  -- a stranger can neither write nor read
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', stranger)::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform public.set_tour_invite(t, 1, secret_a, '[]'::jsonb); exception when others then refused := true; end;
  assert refused, 'a non-member cannot set an invite';
  select count(*) into n from public.tour_invite_keys where tour_id = t;
  assert n = 0, 'a non-member cannot read the locked keys';

  -- someone leaves: the secret and keys go, and a new chat key is asked for
  perform set_config('role', 'postgres', true);
  delete from public.tour_members where tour_id = t and user_id <> mitu and user_id = (select user_id from public.tour_members where tour_id = t and user_id <> mitu limit 1);
  if found then
    assert (select invite_secret_enc from public.tours where id = t) is null, 'the secret is cleared when a member leaves';
    assert (select count(*) from public.tour_invite_keys where tour_id = t) = 0, 'the locked keys are deleted when a member leaves';
    assert (select key_rotate from public.tours where id = t), 'a new chat key is still asked for';
  else
    raise notice 'only one member in the demo tour: leave check skipped';
  end if;
end $$;
rollback;
