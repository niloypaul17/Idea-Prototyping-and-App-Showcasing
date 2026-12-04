-- Privacy test (migration 20261206090000_private_credits.sql): each person sees only their own
-- private information. Runs as the normal signed-in role ("authenticated") so row level security
-- and column permissions apply. One transaction, ROLLED BACK: nothing is kept.
-- Run: npx supabase db query --remote --yes -f tests/sql/privacy.test.sql (no output = all passed)
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  mitu_balance integer := (select credits from public.profiles where id = mitu);
  failed boolean;
  seen integer;
begin
  assert mitu is not null and rafi is not null, 'demo users missing';

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);

  -- 1. someone else's credit balance can't be read
  failed := false;
  begin
    perform credits from public.profiles where id = rafi;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'another person''s credits are private';

  -- 2. the public part of a profile still can
  assert (select full_name from public.profiles where id = rafi) is not null, 'names stay visible';

  -- 3. my own balance comes from my_credits()
  assert public.my_credits() = mitu_balance, 'I see my own balance';

  -- 4. other private tables show nothing of Rafi's
  select count(*) into seen from public.trips where user_id = rafi;
  assert seen = 0, 'trips are private';
  select count(*) into seen from public.presence where user_id = rafi;
  assert seen = 0, 'presence is private';
  select count(*) into seen from public.private_details where user_id = rafi;
  assert seen = 0, 'private details are private';
  select count(*) into seen from public.ai_requests where user_id = rafi;
  assert seen = 0, 'AI requests are private';
  select count(*) into seen from public.credit_ledger where user_id = rafi;
  assert seen = 0, 'the credit ledger is private';
end;
$$;

rollback;
