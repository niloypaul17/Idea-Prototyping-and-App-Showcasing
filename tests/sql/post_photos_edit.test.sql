-- Photos of a post that is up: added, taken out, dressed; checked again only when needed; a checked file is never replaced.
begin;
do $$
declare mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test'); rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  p uuid; r public.feed_posts; why text; at text; big text; told integer; was timestamptz := now() - interval '3 days'; pen jsonb := '[{"t":"pen","x":0.5,"y":0.5,"s":1,"p":[{"c":"coral","w":2,"d":"1 1 500 500"}]}]';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  insert into public.feed_posts (author_id, body, audience, status, extras, scan_tries, published_at)
    values (mitu, 'Trip', 'public', 'published', '{"places":["Lake","Hill"],"location":"Sylhet · Lake · Hill","checked":"x"}', 1, was) returning id into p;
  at := mitu || '/' || p || '/'; big := at || '17670000000000';
  perform set_config('haatmilao.checker', 'on', true);
  update public.feed_posts set media = jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', at || '0.jpg', 'w', 4, 'h', 3), jsonb_build_object('kind', 'photo', 'path', at || '1.jpg')) where id = p;
  perform set_config('haatmilao.checker', '', true);
  insert into public.post_mentions (post_id, user_id) select p, rafi where false;
  insert into storage.objects (bucket_id, name, metadata) select 'feed-media', x, '{"size":10}' from unnest(array[at || '0.jpg', at || '1.jpg']) x;

  -- which names may be uploaded
  assert public.can_add_later(big || '.jpg'), 'a new file';
  assert not public.can_add_later(at || '0.jpg') and not public.can_add_later(at || '7.jpg'), 'never an old name';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  assert not public.can_add_later(big || '.jpg'), 'not to the post of somebody else';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);

  -- the other order and a sticker: up at once, places follow, nothing new to check
  perform public.edit_feed_post(p, 'Trip', 'public', null, jsonb_build_array(jsonb_build_object('path', at || '1.jpg'), jsonb_build_object('path', at || '0.jpg', 'w', 999)),
    '[{},{"filter":"warm","overlays":[{"t":"sticker","v":"tea","x":0.5,"y":0.5,"s":1}]}]');
  select * into r from public.feed_posts where id = p;
  assert r.status = 'published' and r.scan_tries = 1 and r.published_at = was and r.extras ->> 'checked' = 'x', 'no new check';
  assert r.media -> 1 ->> 'w' = '4', 'what is known of a file comes from the database';
  assert r.extras -> 'places' = '["Hill","Lake"]' and r.extras ->> 'location' = 'Sylhet · Hill · Lake', r.extras::text;
  assert r.extras -> 'dress' -> 1 ->> 'filter' = 'warm';
  -- one photo out
  perform public.edit_feed_post(p, 'Trip', 'public', null, jsonb_build_array(jsonb_build_object('path', at || '0.jpg')), '[{}]');
  select * into r from public.feed_posts where id = p;
  assert r.status = 'published' and jsonb_array_length(r.media) = 1 and r.extras ->> 'location' = 'Sylhet · Lake' and not r.extras ? 'dress', r.extras::text;

  -- a new photo that is not there, and one of another post
  begin perform public.edit_feed_post(p, 'x', 'public', null, jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', big || '.jpg'))); why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'The upload did not work. Try again.', why;
  insert into storage.objects (bucket_id, name, metadata) values ('feed-media', 'elsewhere/1/1.jpg', '{"size":10}'), ('feed-media', big || '.jpg', '{"size":10}');
  begin perform public.edit_feed_post(p, 'x', 'public', null, '[{"kind":"photo","path":"elsewhere/1/1.jpg"}]'); why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'Those files do not belong to this post', why;
  -- a new photo: only the author sees the post until it is checked
  perform public.edit_feed_post(p, 'Trip', 'public', null, jsonb_build_array(jsonb_build_object('path', at || '0.jpg'), jsonb_build_object('kind', 'photo', 'path', big || '.jpg')));
  select * into r from public.feed_posts where id = p;
  assert r.status = 'pending' and r.scan_tries = 0 and jsonb_array_length(r.media) = 2 and not r.extras ? 'checked', 'waits for the check';
  begin perform public.publish_unchecked(p); why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'Post not found', 'no way around the check';
  begin perform public.edit_feed_post(p, 'x', 'public'); why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'Post not found', 'not while it is checked';
  select count(*) into told from public.notifications;
  perform public.start_feed_scan(p, mitu);
  perform public.publish_checked(p);
  select * into r from public.feed_posts where id = p;
  assert r.status = 'published' and r.published_at = was and r.extras ? 'checked', 'up again, at its old place';
  assert (select count(*) from public.notifications) = told, 'nobody is told twice';
  assert not public.can_add_later(big || '.jpg'), 'and now its name is taken';

  -- a drawing is looked at, the same one only once
  perform public.edit_feed_post(p, 'Trip', 'public', null, null, jsonb_build_array(jsonb_build_object('overlays', pen)));
  assert (select status from public.feed_posts where id = p) = 'pending', 'a new drawing is checked';
  perform public.start_feed_scan(p, mitu);
  perform public.publish_checked(p);
  perform public.edit_feed_post(p, 'Trip!', 'public', null, null, jsonb_build_array(jsonb_build_object('filter', 'cool', 'overlays', pen)));
  assert (select status from public.feed_posts where id = p) = 'published', 'an old one is not';
  begin perform public.edit_feed_post(p, 'x', 'public', null, null, '[{"overlays":[{"t":"poll","x":0.5,"y":0.5,"s":1,"v":"a","o":["b","c"]}]}]'); why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'Those stickers or words cannot be used', why;

  -- a blurred post without its photo is read again; without any photo there is nothing to read
  perform set_config('haatmilao.checker', 'on', true);
  update public.feed_posts set extras = extras || '{"blur":"sexual"}' where id = p;
  perform set_config('haatmilao.checker', '', true);
  perform public.edit_feed_post(p, 'Trip', 'public', null, jsonb_build_array(jsonb_build_object('path', at || '0.jpg')));
  select * into r from public.feed_posts where id = p;
  assert r.status = 'pending' and not r.extras ? 'blur', 'checked again';
  perform public.start_feed_scan(p, mitu);
  perform public.publish_checked(p);
  perform public.edit_feed_post(p, 'Words', 'public', null, '[]');
  select * into r from public.feed_posts where id = p;
  assert r.status = 'published' and r.media = '[]' and not r.extras ? 'checked' and not r.extras ? 'places', 'words only';
  begin perform public.edit_feed_post(p, ' ', 'public', null, '[]'); why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'Write something first', why;

  -- files that are out are cleaned up after a day
  update storage.objects set created_at = now() - interval '2 days' where name like at || '%';
  assert (select count(*) from public.stale_files() where path like at || '%') = 3, 'old files go';

  -- ten checks an hour
  insert into public.post_rechecks (user_id) select mitu from generate_series(1, 10);
  begin perform public.edit_feed_post(p, 'x', 'public', null, jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', big || '.jpg'))); why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'Too many posts checked this hour', why;
end $$;
rollback;
