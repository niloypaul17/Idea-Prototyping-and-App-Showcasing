-- Test of the people search limit, reports on game comments and the list of files that can go
-- (migration 20270107090000_leftovers.sql). One transaction that is ROLLED BACK: nothing is kept.
begin;

do $$
declare
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  as_admin text := json_build_object('sub', mitu, 'email', 'admin.one@haatmilao.test')::text;
  h uuid := (select id from public.circles order by created_at limit 1); g uuid; bad uuid; c uuid; p uuid; q uuid; failed boolean; i integer;
  f text := arif::text || '/' || gen_random_uuid()::text || '/';
begin
  assert arif is not null and mitu is not null, 'demo users missing';

  -- 120 searches an hour, then it stops; an hour later it works again
  delete from public.people_search_counts where user_id = arif;
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  for i in 1..120 loop perform * from public.search_people('mitu'); end loop;
  failed := false;
  begin perform * from public.search_people('mitu'); exception when others then failed := sqlerrm like 'That is a lot of searches%'; end;
  assert failed, 'search 121 went through';
  update public.people_search_counts set since = now() - interval '2 hours' where user_id = arif;
  assert exists (select 1 from public.search_people('mitu') s where s.id = mitu), 'an hour later search should work';
  assert (select n from public.people_search_counts where user_id = arif) = 1, 'the count should start again';

  -- a game comment can be reported once, not my own, and an admin can take it away
  insert into public.hub_games (owner_id, title, status, cover_path, web_file) values (arif, 'Leftovers test', 'approved', f || 'cover.jpg', f || 'live.html') returning id into g;
  insert into public.hub_comments (game_id, user_id, body) values (g, arif, 'a rude comment') returning id into c;
  failed := false;
  begin perform public.report_content('hub_comment', c, 'harassment', ''); exception when others then failed := true; end;
  assert failed, 'reported my own comment';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.report_content('hub_comment', c, 'harassment', '');
  assert exists (select 1 from public.reports where kind = 'hub_comment' and target_id = c and target_user = arif and snapshot = 'a rude comment'), 'report not saved';
  perform set_config('request.jwt.claims', as_admin, true);
  perform public.handle_report('hub_comment', c, 'hide');
  assert not exists (select 1 from public.hub_comments where id = c), 'the comment is still there';

  -- files: a turned-down game keeps its files for 30 days
  insert into public.hub_games (owner_id, title, cover_path, web_file) values (arif, 'Turned down', f || 'bad.jpg', f || 'bad.html') returning id into bad;
  update public.hub_games set status = 'rejected' where id = bad;
  assert (select closed_at from public.hub_games where id = bad) is not null, 'no date on a turned-down game';
  insert into storage.objects (bucket_id, name, created_at) values
    ('game-media', f || 'cover.jpg', now() - interval '90 days'), ('game-files', f || 'live.html', now() - interval '90 days'),
    ('game-files', f || 'old-version.html', now() - interval '3 days'), ('game-files', f || 'just-sent.html', now()),
    ('game-media', f || 'bad.jpg', now() - interval '40 days'), ('game-files', f || 'bad.html', now() - interval '40 days');
  assert (select array_agg(path) from public.stale_files() where path like f || '%') = array[f || 'old-version.html'], 'only the old version may go';
  update public.hub_games set closed_at = now() - interval '31 days' where id = bad;
  assert (select count(*) from public.stale_files() where path in (f || 'bad.jpg', f || 'bad.html')) = 2, 'files of a game turned down 31 days ago should go';
  assert (select title from public.hub_games where id = bad and web_file is null) = 'Turned down', 'its texts stay';
  assert not exists (select 1 from public.stale_files() where path in (f || 'cover.jpg', f || 'live.html')), 'a live game lost its files';
  update public.hub_games set status = 'pending' where id = bad;
  assert (select closed_at from public.hub_games where id = bad) is null, 'sent in again: the clock stops';

  -- relay photos: only when the relay is over, 30 days on, and no theft report is open
  insert into public.posts (author_id, circle_id, approx_lat, approx_lng, category, title, status) values (arif, h, 23.8, 90.4, 'relay', 'Over', 'cancelled') returning id into p;
  insert into public.posts (author_id, circle_id, approx_lat, approx_lng, category, title, status) values (arif, h, 23.8, 90.4, 'relay', 'Running', 'open') returning id into q;
  insert into storage.objects (bucket_id, name, created_at) values
    ('relay-photos', p::text || '/old.jpg', now() - interval '31 days'), ('relay-photos', p::text || '/new.jpg', now() - interval '5 days'),
    ('relay-photos', q::text || '/old.jpg', now() - interval '31 days');
  assert (select array_agg(path) from public.stale_files() where path like p::text || '%' or path like q::text || '%') = array[p::text || '/old.jpg'], 'wrong relay photos';
  insert into public.relay_disputes (post_id, reporter_id) values (p, arif);
  assert not exists (select 1 from public.stale_files() where path like p::text || '%'), 'a photo in an open theft report must stay';

  -- nobody but the server may ask for the list
  assert not has_function_privilege('authenticated', 'public.stale_files()', 'execute') and not has_function_privilege('anon', 'public.stale_files()', 'execute'), 'stale_files is open';
end;
$$;

rollback;
