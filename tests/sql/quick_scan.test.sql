-- Test of Quick scan (migration 20261205100000_quick_scan.sql): who can see and accept a request
-- outside its circle. Everything runs in one transaction that is ROLLED BACK: nothing is kept.
-- The visibility checks run as the normal signed-in role ("authenticated"), because the database
-- owner skips row level security.
-- Run: npx supabase db query --remote --yes -f tests/sql/quick_scan.test.sql (no output = all passed)
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  c uuid;
  private_post uuid;
  shared_post uuid;
  failed boolean;
begin
  assert mitu is not null and rafi is not null and arif is not null, 'demo users missing';

  -- 1. Arif makes a circle nobody else is in and asks twice near Kuril: one circle-only, one shared
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  c := public.create_circle('Quick scan test circle', 'campus', 23.82, 90.42);
  private_post := public.create_post(c, 'ask', 'study', 'Circle-only ask', '', null, 'normal', 1, 15,
    '', 23.8201, 90.4201);
  shared_post := public.create_post(c, 'ask', 'urgent', 'Shared urgent ask', '', null, 'high', 1, 15,
    '', 23.8202, 90.4202);
  assert not (select open_nearby from public.posts where id = shared_post), 'off unless switched on';
  perform public.set_open_nearby(shared_post, true);
  assert (select open_nearby from public.posts where id = shared_post), 'the author switches it on';

  -- from here on, act as a normal signed-in user so the visibility rules apply
  perform set_config('role', 'authenticated', true);

  -- 2. Mitu is not in Arif's circle: she sees only the shared request
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert not exists (select 1 from public.posts where id = private_post), 'circle-only stays private';
  assert exists (select 1 from public.posts where id = shared_post), 'shared request is visible';
  assert exists (select 1 from public.quick_scan(23.82, 90.42, 2000) where id = shared_post),
    'quick scan finds the shared request nearby';
  assert not exists (select 1 from public.quick_scan(23.82, 90.42, 2000) where id = private_post),
    'quick scan never shows a circle-only request from another circle';
  assert not exists (select 1 from public.quick_scan(24.5, 91.0, 2000) where id = shared_post),
    'too far away: not in the scan';
  assert not exists (select 1 from public.post_locations where post_id = shared_post),
    'the exact spot stays hidden before matching';

  -- she can't switch someone else's request, and can't accept the circle-only one
  failed := false;
  begin
    perform public.set_open_nearby(shared_post, false);
  exception when others then failed := true;
  end;
  assert failed, 'only the author switches it';
  failed := false;
  begin
    perform public.accept_post(private_post, 'nearby');
  exception when others then failed := true;
  end;
  assert failed, 'a circle-only request can''t be accepted from outside';

  -- 3. She helps with the shared one: she is the helper, sees it and its exact spot
  perform public.accept_post(shared_post, 'nearby');
  assert (select helper_id from public.posts where id = shared_post) = mitu, 'Mitu is the helper';
  assert not exists (select 1 from public.post_locations where post_id = shared_post),
    'the matched helper does NOT get the exact spot until the author shares it (address vault)';

  -- 4. Once matched it is not open any more: Rafi (also outside) can't see it now
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert not exists (select 1 from public.posts where id = shared_post), 'matched: hidden from outsiders';
  assert not exists (select 1 from public.quick_scan(23.82, 90.42, 2000) where id = shared_post),
    'matched: gone from the scan';
end;
$$;

rollback;
