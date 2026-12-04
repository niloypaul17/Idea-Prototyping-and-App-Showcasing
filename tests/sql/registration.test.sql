-- Registration is closed while Haatmilao is in testing (migration 20261207090000_registration_closed.sql).
-- A new account is refused unless a main admin let that one email in (allow_signup), and the invite works once.
-- One transaction, ROLLED BACK. Run: npx supabase db query --remote --yes -f tests/sql/registration.test.sql
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  as_admin text := json_build_object('sub', mitu, 'email', 'arnob.admin@haatmilao.test')::text;
  as_mitu text := json_build_object('sub', mitu, 'email', 'mitu.demo@haatmilao.test')::text;
  err text;
  n int;
begin
  -- 1. a stranger can't create an account
  err := '';
  begin
    insert into auth.users (id, instance_id, aud, role, email)
    values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'stranger@example.com');
  exception when others then err := sqlerrm; end;
  assert err = 'Registration is closed while Haatmilao is in testing', 'stranger: ' || err;

  -- 2. an ordinary member can't open the door
  perform set_config('request.jwt.claims', as_mitu, true);
  err := '';
  begin perform public.allow_signup('friend@example.com');
  exception when others then err := sqlerrm; end;
  assert err = 'Admins only', 'member invite: ' || err;

  -- 3. a main admin lets one email in (case doesn't matter); it works once
  perform set_config('request.jwt.claims', as_admin, true);
  perform public.allow_signup('  Judge@Example.com ');
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
  values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          'judge@example.com', '{"full_name":"Test Judge"}');
  select count(*) into n from public.profiles p join auth.users u on u.id = p.id where u.email = 'judge@example.com';
  assert n = 1, 'the invited account should get a profile';
  select count(*) into n from public.signup_allowlist where email = 'judge@example.com';
  assert n = 0, 'an invite is used up';

  -- 4. the list itself is not readable through the API
  perform set_config('role', 'authenticated', true);
  err := '';
  begin select count(*) into n from public.signup_allowlist;
  exception when insufficient_privilege then err := 'denied'; end;
  assert err = 'denied' or n = 0, 'signed-in people must not read the invite list';
end $$;

rollback;
