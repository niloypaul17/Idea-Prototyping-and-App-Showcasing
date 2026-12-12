-- Test of the community games hub (migration 20261220090000_game_hub.sql). ROLLED BACK.
-- Run: npx supabase db query --remote --yes -f tests/sql/game_hub.test.sql (no ERROR = pass)
begin;
do $$
declare
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  adm uuid := (select id from auth.users where email = 'admin.one@haatmilao.test');
  g uuid; failed boolean; n integer; folder text;
  theme jsonb := '{"bg":"#101820","accent":"#ff7a00"}';
begin
  perform set_config('role', 'postgres', true);
  update public.profiles set verified = true where id in (arif, mitu); -- Known
  folder := arif::text || '/' || gen_random_uuid()::text;
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);

  -- a good browser game is accepted and waits for review
  g := public.submit_game(null, 'Tiny Dash', 'Run and jump', 'A small game. Made in Dhaka.', 'platformer', array['web'], array['pixel'],
    '1.0', theme, folder || '/cover.png', array[folder || '/s1.png'], folder || '/game.html', null, null, null, null);
  assert (select status from public.hub_games where id = g) = 'pending', 'new games are pending';

  -- nobody else sees it before approval
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.hub_games where id = g;
  perform set_config('role', 'postgres', true);
  assert n = 0, 'others can''t see a pending game';

  -- bad input is refused: link to an unknown site, a path in someone else's folder, an .exe download
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  failed := false;
  begin perform public.submit_game(null, 'Bad link', '', 'Download at https://evil.example.com/x', 'other', array['web'], '{}', '1.0', theme, null, '{}', folder || '/g.html', null, null, null, null);
  exception when others then failed := true; end;
  assert failed, 'unknown link refused';
  failed := false;
  begin perform public.submit_game(null, 'Other folder', '', '', 'other', array['web'], '{}', '1.0', theme, null, '{}', mitu::text || '/' || gen_random_uuid()::text || '/g.html', null, null, null, null);
  exception when others then failed := true; end;
  assert failed, 'someone else''s folder refused';
  failed := false;
  begin perform public.submit_game(null, 'Exe file', '', '', 'other', array['windows'], '{}', '1.0', theme, null, '{}', null, folder || '/setup.exe', 'setup.exe', 1000, null);
  exception when others then failed := true; end;
  assert failed, '.exe download refused (zip or apk only)';
  failed := false;
  begin perform public.submit_game(null, 'Bad colour', '', '', 'other', array['web'], '{}', '1.0', '{"bg":"red"}', null, '{}', folder || '/g.html', null, null, null, null);
  exception when others then failed := true; end;
  assert failed, 'colours must be hex';

  -- a normal person can't approve
  failed := false;
  begin perform public.admin_review_game(g, 'approve'); exception when others then failed := true; end;
  assert failed, 'only admins approve';

  -- admin approves; now everyone sees it; rating and plays work; owner can't rate
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'email', 'admin.one@haatmilao.test')::text, true);
  perform public.admin_review_game(g, 'approve');
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.hub_games where id = g;
  perform set_config('role', 'postgres', true);
  assert n = 1, 'approved games are public';
  perform public.rate_game(g, 5);
  perform public.rate_game(g, 4);
  assert (select rating_count from public.hub_games where id = g) = 1 and (select rating_sum from public.hub_games where id = g) = 4, 'one rating per person, latest counts';
  perform public.count_play(g); perform public.count_play(g);
  assert (select plays from public.hub_games where id = g) = 1, 'one play per person';
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  failed := false;
  begin perform public.rate_game(g, 5); exception when others then failed := true; end;
  assert failed, 'no rating your own game';

  -- editing sends it back to review
  perform public.submit_game(g, 'Tiny Dash 2', 'Run and jump', 'Updated', 'platformer', array['web'], array['pixel'], '1.1', theme, null, '{}', folder || '/game.html', null, null, null, null);
  assert (select status from public.hub_games where id = g) = 'pending', 'edits need review again';

  -- three different reports send an approved game back to review
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'email', 'admin.one@haatmilao.test')::text, true);
  perform public.admin_review_game(g, 'approve');
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.report_game(g, 'looks like a scam');
  perform set_config('request.jwt.claims', json_build_object('sub', adm)::text, true);
  perform public.report_game(g, 'bad one');
  assert (select status from public.hub_games where id = g) = 'approved', 'two reports are not enough';
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.report_game(g, 'third person');
  assert (select status from public.hub_games where id = g) = 'pending', 'three reports send it back to review';
end;
$$;
rollback;
