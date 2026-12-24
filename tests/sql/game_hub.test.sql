-- Test of the community games hub (migrations 20261220090000_game_hub.sql and 20270105090000_game_drafts.sql). ROLLED BACK.
-- Run: npx supabase db query --remote --yes -f tests/sql/game_hub.test.sql (no ERROR = pass)
begin;
do $$
declare
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  adm uuid := (select id from auth.users where email = 'admin.one@haatmilao.test');
  g uuid; failed boolean; n integer; folder text; t text;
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

  -- an edit of a live game is a draft: the page stays as it was, and only the maker and the admins can read the draft
  perform public.submit_game(g, 'Tiny Dash 2', 'Run and jump', 'Updated', 'platformer', array['web','windows'], array['pixel'], '1.1', theme, null, '{}',
    folder || '/game2.html', folder || '/v2.zip', 'v2.zip', 1000, null,
    array['https://store.steampowered.com/app/1/x', 'https://me.itch.io/tiny'], '{"features":["Two players"],"controls":"Arrow keys","trailer":"https://youtu.be/abcdefgh123","evil":"<b>"}', 'Two players now');
  assert (select status = 'approved' and title = 'Tiny Dash' and web_file = folder || '/game.html' from public.hub_games where id = g), 'the live page did not change';
  assert (select data ->> 'title' = 'Tiny Dash 2' and not (data -> 'extra' ? 'evil') and scan_status = 'none' from public.hub_drafts where game_id = g), 'the draft has the edit, unknown keys are dropped';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.hub_drafts where game_id = g;
  perform set_config('role', 'postgres', true);
  assert n = 0, 'a draft never shows to others';
  failed := false; begin perform public.set_game_look(g, theme, '{}'); exception when others then failed := true; end;
  assert failed, 'only the owner changes the look';
  failed := false; begin perform public.submit_game(g, 'Taken over', '', '', 'other', array['web'], '{}', '1', theme, null, '{}', mitu::text || '/' || gen_random_uuid()::text || '/g.html', null, null, null, null); exception when others then failed := true; end;
  assert failed, 'only the owner can edit';
  perform public.discard_game_draft(g);
  assert exists (select 1 from public.hub_drafts where game_id = g), 'only the owner drops a draft';

  -- the scanner's result lands on the file it looked at
  perform public.set_game_scan(g, 'clean', '60 scanners', folder || '/v2.zip');
  assert (select scan_status from public.hub_drafts where game_id = g) = 'clean' and (select scan_status from public.hub_games where id = g) = 'none', 'scan of the draft file';

  -- a phone saves the draft again without the extras: they stay, and so does the scan of the same file
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.submit_game(g, 'Tiny Dash 2b', 'Run and jump', 'Updated', 'platformer', array['web','windows'], array['pixel'], '1.1', theme, null, '{}',
    folder || '/game2.html', folder || '/v2.zip', 'v2.zip', 1000, 'https://me.itch.io/new');
  assert (select data -> 'extra' ->> 'controls' = 'Arrow keys' and scan_status = 'clean' and data -> 'links' = '["https://me.itch.io/new","https://me.itch.io/tiny"]'::jsonb
          from public.hub_drafts where game_id = g), 'extras, scan and the other links are kept';

  -- bad extras, links and looks are refused
  foreach t in array array['{"trailer":"https://evil.example.com/v"}', '{"features":["go to https://evil.example.com/x"]}', '{"controls":"www.evil.com"}', '{"banner":"someone/else.png"}', '{"features":"no list"}'] loop
    failed := false; begin perform public.submit_game(g, 'Tiny Dash 2', '', '', 'other', array['web'], '{}', '1', theme, null, '{}', folder || '/game.html', null, null, null, null, null, t::jsonb); exception when others then failed := true; end;
    assert failed, 'refused: ' || t;
  end loop;
  foreach t in array array['https://bit.ly/x', 'http://itch.io/x', 'https://itch.io.evil.com/x', 'https://evil.com/store.steampowered.com/', 'javascript:alert(1)', 'https://itch.io@evil.com/'] loop
    failed := false; begin perform public.submit_game(g, 'Tiny Dash 2', '', '', 'other', array['web'], '{}', '1', theme, null, '{}', folder || '/game.html', null, null, null, null, array[t]); exception when others then failed := true; end;
    assert failed, 'refused: ' || t;
  end loop;
  failed := false; begin perform public.submit_game(g, 'Tiny Dash 2', '', '', 'other', array['web'], '{}', '1', theme, null, '{}', folder || '/game.html', null, null, null, null, array_fill('https://itch.io/x'::text, array[5])); exception when others then failed := true; end;
  assert failed, 'at most 4 links';
  foreach t in array array['{"font":"url(x)"}', '{"layout":"<style>"}', '{"button":"x;y"}'] loop
    failed := false; begin perform public.set_game_look(g, theme, t::jsonb); exception when others then failed := true; end;
    assert failed, 'refused look: ' || t;
  end loop;
  perform public.set_game_look(g, '{"bg":"#ffffff","accent":"#000000"}', '{"layout":"poster","font":"code"}');
  assert (select look ->> 'layout' = 'poster' and look ->> 'button' = 'solid' and h.theme ->> 'bg' = '#ffffff' and status = 'approved' from public.hub_games h where id = g), 'the look is live at once';

  -- a file that a game or a draft uses can't be put there again
  assert public.game_file_in_use(folder || '/game.html') and public.game_file_in_use(folder || '/v2.zip') and not public.game_file_in_use(folder || '/new.zip'), 'files in use';
  perform set_config('role', 'authenticated', true);
  failed := false; begin insert into storage.objects (bucket_id, name) values ('game-files', folder || '/game.html'); exception when others then failed := true; end;
  insert into storage.objects (bucket_id, name) values ('game-files', folder || '/new.zip');
  perform set_config('role', 'postgres', true);
  assert failed, 'no swapping of a reviewed file';

  -- the admin rejects, the maker sends again, the admin approves what they saw
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'email', 'admin.one@haatmilao.test')::text, true);
  assert (select is_update and title = 'Tiny Dash 2b' and cardinality(links) = 2 from public.admin_games_queue() q where q.id = g), 'the update is in the queue';
  failed := false; begin perform public.admin_review_game(g, 'approve', '', now() - interval '1 hour'); exception when others then failed := true; end;
  assert failed, 'changed since the admin looked';
  perform public.admin_review_game(g, 'reject', 'Add a cover');
  assert (select status = 'rejected' and reject_reason = 'Add a cover' from public.hub_drafts where game_id = g) and (select status from public.hub_games where id = g) = 'approved', 'only the draft is refused';
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.submit_game(g, 'Tiny Dash 2', 'Run and jump', 'Updated', 'platformer', array['web','windows'], array['pixel'], '1.1', theme, null, '{}',
    folder || '/game2.html', folder || '/v2.zip', 'v2.zip', 1000, null, array['https://me.itch.io/tiny']);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'email', 'admin.one@haatmilao.test')::text, true);
  perform public.admin_review_game(g, 'approve', '', (select updated_at from public.admin_games_queue() q where q.id = g));
  assert (select title = 'Tiny Dash 2' and version = '1.1' and web_file = folder || '/game2.html' and external_url = 'https://me.itch.io/tiny' and scan_status = 'clean'
            and whats_new = 'Two players now' and extra ->> 'controls' = 'Arrow keys' and rating_count = 1 and plays = 1 and status = 'approved' and look ->> 'layout' = 'poster'
          from public.hub_games where id = g), 'the draft is live now, stars and plays stay';
  assert not exists (select 1 from public.hub_drafts where game_id = g), 'no draft left';

  -- the same values again: nothing to review
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.submit_game(g, 'Tiny Dash 2', 'Run and jump', 'Updated', 'platformer', array['web','windows'], array['pixel'], '1.1', theme, null, '{}',
    folder || '/game2.html', folder || '/v2.zip', 'v2.zip', 1000, null, array['https://me.itch.io/tiny']);
  assert not exists (select 1 from public.hub_drafts where game_id = g), 'only the colours changed: no review';

  -- three different reports send an approved game back to review
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'email', 'admin.one@haatmilao.test')::text, true);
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
