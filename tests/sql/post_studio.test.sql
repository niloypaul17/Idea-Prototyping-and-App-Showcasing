-- Songs, looks, places per photo, 10 files and tagged people with photos (migration 20270109090000). ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  circ uuid := gen_random_uuid();
  p uuid; p2 uuid; p3 uuid; base text; failed boolean; x jsonb; files jsonb;
begin
  insert into public.circles (id, name) values (circ, 'Studio test');
  insert into public.circle_members (circle_id, user_id) values (circ, mitu), (circ, rafi);
  insert into public.songs (id, title, artist, licence, page, mp3, seconds, words) values
    (900001, 'River Morning', 'Test Artist', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/A', 'https://upload.wikimedia.org/a.mp3', 60, 'calm piano রবীন্দ্রসংগীত'),
    (900002, 'Fast Train', 'Other Artist', 'CC0', 'https://commons.wikimedia.org/wiki/B', 'https://upload.wikimedia.org/b.mp3', 40, 'rock');
  failed := false;
  begin insert into public.songs (id, title, artist, licence, page, mp3, seconds) values (900003, 'x', 'y', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/C', 'https://upload.wikimedia.org/c.mp3', 60); exception when check_violation then failed := true; end;
  assert failed, 'a share-alike song cannot be in the list';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);

  -- 1. search: every word counts, in title, artist or words, Bangla too
  assert (select array_agg(id) from public.find_songs('river piano') where id > 900000) = array[900001], 'both words match one song';
  assert exists (select 1 from public.find_songs('রবীন্দ্র') where id = 900001), 'Bangla words';
  assert not exists (select 1 from public.find_songs('river rock') where id > 900000), 'words of two songs match none';
  assert (select count(*) from public.find_songs('bangla')) >= 20 and (select count(*) from public.find_songs('hindi')) = 40, 'Bangla and Hindi songs';
  assert (select count(*) from public.find_songs('gramophone')) = 11 and (select count(*) from public.find_songs('রাগ')) = 40, 'old records, and raags in Bangla letters';
  assert exists (select 1 from public.find_songs('राग मालकौंस')) and (select count(*) from public.find_songs('lofi')) >= 2, 'Hindi letters, lofi';
  assert not exists (select page from public.songs group by page having count(*) > 1), 'no song twice';

  -- 2. ten files with three videos, a fourth video is refused; unknown keys are dropped
  p := public.create_feed_post(circ, 'Studio', 'community');
  base := mitu || '/' || p || '/';
  select jsonb_agg(jsonb_build_object('kind', case when n < 4 then 'video' else 'photo' end, 'path', base || n || case when n < 4 then '.mp4' else '.jpg' end)) into files from generate_series(0, 9) n;
  failed := false;
  begin perform public.attach_feed_media(p, files); exception when others then failed := sqlerrm like 'Up to 3 videos%'; end;
  assert failed, 'four videos are refused';
  files := jsonb_set(files, '{3}', jsonb_build_object('kind', 'photo', 'path', base || '3.jpg', 'note', 'unread words'));
  perform public.attach_feed_media(p, files);
  assert (select jsonb_array_length(media) = 10 and not (media -> 3) ? 'note' from public.feed_posts where id = p), 'ten files, nothing extra kept';

  -- 3. look, places and song: cleaned; the credit comes from the list, the part stays inside the song
  perform public.set_post_extras(p, jsonb_build_object('look', 'kite', 'filter', 'warm', 'location', 'Our trip', 'places', jsonb_build_array('Sylhet', null, ' Sajek ', 'Sylhet'),
    'song', jsonb_build_object('id', 900001, 'from', 58, 'len', 15, 'title', 'Fake', 'mp3', 'https://evil.example/x.mp3')), array[rafi]);
  select extras into x from public.feed_posts where id = p;
  assert x ->> 'look' = 'kite' and x ->> 'filter' = 'warm', 'look and the older choices';
  assert x -> 'places' = '["Sylhet", "", "Sajek", "Sylhet"]'::jsonb and x ->> 'location' = 'Our trip · Sylhet · Sajek', 'a place for each photo, all of them readable for the check';
  assert x -> 'song' ->> 'title' = 'River Morning' and x -> 'song' ->> 'mp3' = 'https://upload.wikimedia.org/a.mp3' and (x -> 'song' ->> 'from')::numeric = 45, 'song from the list, part inside the song';

  -- 4. refused: a song that is not in the list, more places than files; an unknown look is dropped
  p2 := public.create_feed_post(circ, 'Second', 'community');
  perform public.attach_feed_media(p2, jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', mitu || '/' || p2 || '/0.jpg')));
  failed := false;
  begin perform public.set_post_extras(p2, '{"song": {"id": 1000000, "from": 0, "len": 15}}', '{}'); exception when others then failed := true; end;
  assert failed, 'an unknown song is refused';
  failed := false;
  begin perform public.set_post_extras(p2, '{"song": {"id": 900001}}', '{}'); exception when others then failed := true; end;
  assert failed, 'a song without a part is refused';
  failed := false;
  begin perform public.set_post_extras(p2, '{"places": ["a", "b"]}', '{}'); exception when others then failed := true; end;
  assert failed, 'more places than photos are refused';
  perform public.set_post_extras(p2, '{"look": "<b>", "location": "Dhaka"}', '{}');
  assert (select extras = '{"location": "Dhaka"}'::jsonb from public.feed_posts where id = p2), 'unknown look dropped, one place kept';

  -- 5. someone else cannot change my post, nor call the inner functions
  p3 := public.create_feed_post(circ, 'Third', 'community');
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  failed := false;
  begin perform public.set_post_extras(p3, '{"look": "kite"}', '{}'); exception when others then failed := true; end;
  assert failed, 'only the author';
  assert not has_function_privilege('authenticated', 'public.set_post_extras_base(uuid,jsonb,uuid[])', 'execute') and not has_function_privilege('anon', 'public.find_songs(text)', 'execute')
     and not has_function_privilege('authenticated', 'public.clean_studio(jsonb,integer)', 'execute') and not has_table_privilege('anon', 'public.songs', 'insert'), 'inner functions are closed';

  -- 6. tags carry the photo and whether they shook hands; the list of handshakes
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  delete from public.handshake_links where mitu in (a_id, b_id) and rafi in (a_id, b_id);
  assert (select (s -> 'mentions' -> 0 ->> 'shook')::boolean = false and s -> 'mentions' -> 0 ? 'avatar' from public.post_social(p, '{}') s), 'tagged, not shaken';
  assert not exists (select 1 from public.my_handshakes() where id = rafi), 'not in my handshakes yet';
  perform public.request_handshake(rafi);
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  perform public.respond_handshake(mitu, true);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  assert (select (s -> 'mentions' -> 0 ->> 'shook')::boolean from public.post_social(p, '{}') s), 'shaken';
  assert exists (select 1 from public.my_handshakes() where id = rafi), 'in my handshakes';
end $$;
rollback;
