-- Videos in parts: what may be attached, who may open which part, the check through the queue, the free wall. ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  mb constant bigint := 1024 * 1024;
  p uuid; b text; item jsonb; bad jsonb; failed boolean; n integer; j record; s jsonb;
begin
  delete from public.jobs; delete from public.follows; delete from public.handshake_links; delete from public.notifications;
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  p := public.create_feed_post(null, 'a long film', 'public');
  b := mitu || '/' || p || '/0';
  item := jsonb_build_object('kind', 'video', 'path', b || '.mp4', 'parts', jsonb_build_array(jsonb_build_object('p', b || '.mp4', 's', 120), jsonb_build_object('p', b || '-2.mp4', 's', 33.5, 'x', 'no')),
    'hd', b || '-hd.mov', 'hdParts', jsonb_build_array(jsonb_build_object('p', b || '-hd.mov', 's', 60), jsonb_build_object('p', b || '-hd-2.mov', 's', 60), jsonb_build_object('p', b || '-hd-3.mov', 's', 33.5)),
    'low', b || '-s.jpg', 'w', 1080, 'h', 1920);
  -- refused: a part of someone else, the first part is another file, no length, one part twice, original parts without an original
  foreach bad in array array[
    jsonb_set(item, '{parts,1,p}', to_jsonb(rafi || '/' || p || '/0-2.mp4')), jsonb_set(item, '{parts,0,p}', to_jsonb(b || '-3.mp4')), item #- '{parts,1,s}',
    jsonb_set(item, '{parts,1,p}', to_jsonb(b || '.mp4')), item - 'hd', jsonb_set(item, '{parts}', '{}'), jsonb_set(item, '{hdParts,1,p}', to_jsonb(b || '-2.mp4'))] loop
    failed := false;
    begin perform public.attach_feed_media(p, jsonb_build_array(bad)); exception when others then failed := sqlerrm = 'Those files do not belong to this post'; end;
    assert failed, 'refused: ' || bad::text;
  end loop;
  insert into storage.objects (bucket_id, name, metadata) values
    ('feed-media', b || '.mp4', jsonb_build_object('size', 40 * mb)), ('feed-media', b || '-2.mp4', jsonb_build_object('size', 11 * mb)), ('feed-media', b || '-s.jpg', jsonb_build_object('size', 100000)),
    ('feed-media', b || '-hd.mov', jsonb_build_object('size', 46 * mb)), ('feed-media', b || '-hd-2.mov', jsonb_build_object('size', 46 * mb)), ('feed-media', b || '-hd-3.mov', jsonb_build_object('size', 20 * mb));
  perform public.attach_feed_media(p, jsonb_build_array(item));
  assert (select media #> '{0,parts,1}' from public.feed_posts where id = p) = jsonb_build_object('p', b || '-2.mp4', 's', 33.5), 'parts are kept, unknown fields are not';

  -- the check: words and small picture first, then the video through the queue
  update public.feed_posts set scan_tries = 1 where id = p;
  s := public.scan_subject(p);
  assert s ->> 'status' = 'pending' and not (s ->> 'queued')::boolean and (s -> 'sizes' ->> (b || '-2.mp4'))::bigint = 11 * mb, 'the checker knows the files and their sizes';
  perform public.queue_scan(p, 'copy', array[b || '.mp4', b || '-2.mp4']);
  assert (select count(*) from public.jobs where kind = 'scan') = 1, 'both parts fit in one job';
  assert (public.scan_subject(p) ->> 'queued')::boolean, 'asking again does not start it twice';
  perform public.scan_answer(p, 'copy', array[b || '.mp4'], true);
  assert (select status from public.feed_posts where id = p) = 'pending', 'one part is still open';
  perform public.scan_answer(p, 'copy', array[b || '-2.mp4'], true);
  assert (select status from public.feed_posts where id = p) = 'published', 'all parts are fine: it is up';
  assert exists (select 1 from public.notifications where user_id = mitu and title = 'Your post is up'), 'and its author hears of it';
  assert (select not (media -> 0 ? 'hd') and not (media -> 0 ? 'hdParts') and held is not null from public.feed_posts where id = p), 'the original waits aside';
  assert (select count(*) from public.jobs where payload ->> 'stage' = 'original') = 2, '112 MB are read in two jobs';

  -- another person: the shown parts yes, the unread original no
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from storage.objects where name like b || '%';
  assert n = 3, 'two parts and the small picture, not the original: ' || n;
  perform set_config('role', 'postgres', true);
  for j in select payload from public.jobs where payload ->> 'stage' = 'original' loop
    perform public.scan_answer(p, 'original', array(select jsonb_array_elements_text(j.payload -> 'paths')), true);
  end loop;
  assert (select media -> 0 ? 'hdParts' and held is null from public.feed_posts where id = p), 'read: the original joins';
  perform set_config('role', 'authenticated', true);
  select count(*) into n from storage.objects where name like b || '%';
  assert n = 6, 'now everything';
  failed := false;
  begin perform public.scan_answer(p, 'copy', '{}', true); exception when insufficient_privilege then failed := true; end;
  assert failed, 'the app itself can never answer the check';
  perform set_config('role', 'postgres', true);

  -- a bad original takes the post down, with a word to the author
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  p := public.create_story(null, '', 'public');
  b := mitu || '/' || p || '/0';
  perform public.attach_feed_media(p, jsonb_build_array(jsonb_build_object('kind', 'video', 'path', b || '.mp4', 'hd', b || '-hd.mov')));
  perform public.publish_checked(p);
  assert (select status from public.feed_posts where id = p) = 'published', 'up with its copy';
  perform public.scan_answer(p, 'original', array[b || '-hd.mov'], false, 'Violent or threatening content is not allowed.');
  assert (select status = 'rejected' and media -> 0 ->> 'hd' is null from public.feed_posts where id = p), 'refused';
  assert exists (select 1 from public.notifications where user_id = mitu and title = 'Your story is not allowed' and body like 'Violent%'), 'the author is told';
  assert not exists (select 1 from public.jobs where payload ->> 'post' = p::text), 'nothing more is read';
  perform public.queue_scan(p, 'first', null); perform public.queue_scan(p, 'first', null);
  assert (select count(*) from public.jobs where payload ->> 'post' = p::text) = 1, 'a second look is queued once';

  -- the wall: admins hear of each level once
  insert into public.app_admins (email) values ('mitu.demo@haatmilao.test') on conflict do nothing;
  insert into storage.objects (bucket_id, name, metadata) values ('feed-media', 'x/y/big', jsonb_build_object('size', 600 * mb));
  perform public.storage_watch(); perform public.storage_watch();
  assert (select count(*) from public.notifications where title = 'Storage is getting full') = (select count(*) from public.app_admins a join auth.users u on lower(u.email) = a.email), 'once at 70 percent';
  update storage.objects set metadata = jsonb_build_object('size', 850 * mb) where name = 'x/y/big';
  perform public.storage_watch();
  assert exists (select 1 from public.notifications where user_id = mitu and title = 'Storage is getting full' and body like '9%'), 'and again at 95';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'email', 'mitu.demo@haatmilao.test')::text, true);
  assert jsonb_array_length(public.admin_storage() -> 'posts') >= 1, 'the admin sees the biggest posts';

  -- new CVs, room and profile photos are looked at once
  delete from public.jobs;
  update public.file_check_mark set at = now() - interval '1 minute';
  insert into storage.objects (bucket_id, name) values ('avatars', 'a/b.jpg'), ('cvs', 'profile/c.pdf'), ('tour-files', 'locked');
  perform public.queue_file_checks(); perform public.queue_file_checks();
  assert (select count(*) from public.jobs where kind = 'file') = 1 and (select jsonb_array_length(payload -> 'files') from public.jobs where kind = 'file') = 2, 'both files, one time';
end $$;
rollback;
