-- Originals next to the shown copies (migration 20270108090000): what may be attached, the room for them, and
-- which feed files the daily clean-up takes. ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  circ uuid := gen_random_uuid();
  p uuid; p2 uuid; st uuid; base text; failed boolean; mb constant bigint := 1024 * 1024;
begin
  insert into public.circles (id, name) values (circ, 'Originals test');
  insert into public.circle_members (circle_id, user_id) values (circ, mitu);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  p := public.create_feed_post(circ, 'With an original', 'community');
  p2 := public.create_feed_post(circ, 'Second', 'community');
  st := public.create_story(circ, '', 'community');
  base := mitu || '/' || p || '/0';

  -- 1. an original of another post, or of an unknown kind, is refused; the right one is taken
  failed := false;
  begin perform public.attach_feed_media(p, jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', base || '.jpg', 'hd', mitu || '/' || p2 || '/0-hd.heic'))); exception when others then failed := true; end;
  assert failed, 'an original of another post is refused';
  failed := false;
  begin perform public.attach_feed_media(p, jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', base || '.jpg', 'hd', base || '-hd.svg'))); exception when others then failed := true; end;
  assert failed, 'an unknown kind of file is refused';
  failed := false;
  begin perform public.attach_feed_media(p, jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', base || '.jpg', 'hd', null))); exception when others then failed := true; end;
  assert failed, 'an empty original is refused';
  perform public.attach_feed_media(p, jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', base || '.jpg', 'hd', base || '-hd.heic')));

  -- 2. uploading: everything goes in until the last 100 MB of the free gigabyte are reached
  perform set_config('role', 'authenticated', true);
  insert into storage.objects (bucket_id, name) values ('feed-media', base || '-hd.heic');
  perform set_config('role', 'postgres', true);
  insert into storage.objects (bucket_id, name, created_at, metadata) values
    ('feed-media', mitu || '/' || p2 || '/1-hd.mov', now() - interval '3 days', jsonb_build_object('size', 450 * mb)),
    ('feed-media', mitu || '/' || p2 || '/2-hd.mov', now() - interval '2 days', jsonb_build_object('size', 300 * mb));
  perform set_config('role', 'authenticated', true);
  insert into storage.objects (bucket_id, name) values ('feed-media', base || '-hd.jpg');
  perform set_config('role', 'postgres', true);
  update storage.objects set metadata = jsonb_build_object('size', 700 * mb) where name like '%/1-hd.mov';
  assert public.storage_room() = 0, 'full';
  perform set_config('role', 'authenticated', true);
  failed := false;
  begin insert into storage.objects (bucket_id, name) values ('feed-media', base || '.jpg'); exception when insufficient_privilege then failed := true; end;
  assert failed, 'no room: refused';
  failed := false;
  begin insert into storage.objects (bucket_id, name) values ('avatars', mitu || '/abcdefgh1.jpg'); exception when insufficient_privilege then failed := true; end;
  assert failed, 'in every bucket';
  perform set_config('role', 'postgres', true);

  -- 3. clean-up: no original of a living post, however much there is; files of ended stories and of deleted posts; nothing else
  insert into storage.objects (bucket_id, name, created_at, metadata) values
    ('feed-media', mitu || '/' || st || '/0.jpg', now() - interval '3 days', jsonb_build_object('size', mb)),
    ('feed-media', mitu || '/' || gen_random_uuid() || '/0.jpg', now() - interval '3 days', jsonb_build_object('size', mb));
  assert not exists (select 1 from public.stale_files() where path like mitu || '/' || p2 || '/%'), 'originals stay for ever';
  assert not exists (select 1 from public.stale_files() where path like mitu || '/' || p || '/%'), 'a live post keeps its files';
  assert not exists (select 1 from public.stale_files() where path like mitu || '/' || st || '/%'), 'a live story keeps its files';
  update public.feed_posts set expires_at = now() - interval '2 days' where id = st;
  assert (select count(*) from public.stale_files() where bucket = 'feed-media' and path like '%/0.jpg') = 2, 'files of an ended story and of a post that is gone';
end $$;
rollback;
