-- Test of "points are set by AI and the server" (migration 20261219090000_ai_points.sql). ROLLED BACK.
-- Run: npx supabase db query --remote --yes -f tests/sql/ai_points.test.sql (no ERROR = pass)
begin;
do $$
declare
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  c uuid; ccode text; p uuid; hc text; i integer; got integer; start_pts integer; post_min integer;
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  c := public.create_circle('Points test circle', 'campus', 23.82, 90.42);
  ccode := (select code from public.circles where id = c);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.join_circle(ccode);

  -- asking for 240 minutes / 8 points with no AI estimate: capped to 30 minutes / 2 points
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  p := public.create_post(c, 'ask', 'study', 'Big claim', '', null, 'normal', 8, 240, 'Library', 23.8201, 90.4201);
  assert (select minutes from public.posts where id = p) = 30, 'minutes capped without an AI estimate';
  assert (select credits from public.posts where id = p) = 2, 'points come from minutes, not from the app';

  -- a forged "AI estimate" written by the user is not trusted
  perform set_config('role', 'authenticated', true);
  insert into public.ai_requests (user_id, task, input, input_hash, provider, ok, result)
  values (arif, 'writer', 'x', 'h1', 'gemini', true, '{"minutes":240}'::jsonb);
  perform set_config('role', 'postgres', true);
  assert not (select by_server from public.ai_requests where input_hash = 'h1'), 'user-written rows are not by_server';
  p := public.create_post(c, 'ask', 'study', 'Forged estimate', '', null, 'normal', 8, 240, 'Library', 23.8201, 90.4201);
  assert (select minutes from public.posts where id = p) = 30, 'forged estimate ignored';

  -- a real (server-written) estimate of 60 allows up to 90 minutes = 6 points
  perform set_config('request.jwt.claims', json_build_object('sub', arif, 'role', 'service_role')::text, true);
  insert into public.ai_requests (user_id, task, input, input_hash, provider, ok, result)
  values (arif, 'writer', 'y', 'h2', 'gemini', true, '{"minutes":60}'::jsonb);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  p := public.create_post(c, 'ask', 'study', 'Real estimate', '', null, 'normal', 8, 240, 'Library', 23.8201, 90.4201);
  assert (select minutes from public.posts where id = p) = 90, 'AI estimate x1.5 is the cap';
  assert (select credits from public.posts where id = p) = 6, '90 minutes = 6 points';

  -- the points of a post can't be edited afterwards
  update public.posts set credits = 8, minutes = 240 where id = p;
  assert (select credits from public.posts where id = p) = 6, 'points stay fixed';

  -- pair cap: the same two people earn at most 8 points a week from each other
  delete from public.ai_requests where input_hash in ('h1', 'h2');
  select credits into start_pts from public.profiles where id = mitu;
  for i in 1..5 loop
    perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
    p := public.create_post(c, 'ask', 'study', 'Repeat help ' || i, '', null, 'normal', 2, 30, 'Library', 23.8201, 90.4201);
    perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
    perform public.accept_post(p, 'browse');
    hc := public.start_handshake(p);
    perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
    perform public.confirm_handshake(p, hc);
  end loop;
  got := (select credits from public.profiles where id = mitu) - start_pts;
  assert got = 8, format('pair cap: expected 8 points from 5 helps, got %s', got);
  assert (select helps_given from public.profiles where id = mitu) >= 5, 'the helps still count';
end;
$$;
rollback;
