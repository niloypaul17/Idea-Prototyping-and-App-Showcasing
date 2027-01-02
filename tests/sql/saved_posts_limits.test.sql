-- Saved posts are mine alone and follow who may see a post; 30 files, 20,000 letters, 90 seconds in a story. ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  a uuid; b uuid; hidden uuid; story uuid; files jsonb; msg text; n integer;
  as_mitu text := json_build_object('sub', mitu, 'role', 'authenticated')::text;
  as_rafi text := json_build_object('sub', rafi, 'role', 'authenticated')::text;
begin
  delete from public.feed_posts; delete from public.blocks;
  insert into public.feed_posts (author_id, body, audience, status, created_at) values (rafi, 'first', 'public', 'published', now() - interval '2 days') returning id into a;
  insert into public.feed_posts (author_id, body, audience, status, created_at) values (rafi, 'second', 'public', 'published', now() - interval '1 day') returning id into b;
  insert into public.feed_posts (author_id, body, audience, status) values (rafi, 'only me', 'private', 'published') returning id into hidden;

  perform set_config('request.jwt.claims', as_mitu, true);
  perform set_config('role', 'authenticated', true);
  insert into public.saved_posts (post_id) values (b);
  insert into public.saved_posts (post_id) values (a);
  begin insert into public.saved_posts (post_id) values (hidden); msg := 'saved'; exception when insufficient_privilege then msg := 'refused'; end;
  assert msg = 'refused', 'a post I may not see cannot be saved';
  begin insert into public.saved_posts (post_id, user_id) values (b, rafi); msg := 'saved'; exception when insufficient_privilege then msg := 'refused'; end;
  assert msg = 'refused', 'nothing is put on the list of somebody else';
  begin update public.saved_posts set saved_at = now(); msg := 'changed'; exception when insufficient_privilege then msg := 'refused'; end;
  assert msg = 'refused', 'the time is the time of the database';

  perform set_config('role', 'postgres', true);
  update public.saved_posts set saved_at = now() - interval '1 hour' where post_id = b;
  perform set_config('role', 'authenticated', true);
  assert (select array_agg(post ->> 'body') from public.saved_page()) = array['first', 'second'], 'the one saved last comes first, not the newest post';
  assert (select array_agg(post ->> 'body') from public.saved_page((select max(saved_at) from public.saved_posts))) = array['second'], 'the next page';
  assert (select count(*) from public.saved_page(null, 1)) = 1, 'the limit';

  perform set_config('request.jwt.claims', as_rafi, true);
  assert (select count(*) from public.saved_posts) = 0 and (select count(*) from public.saved_page()) = 0, 'nobody else sees my list';
  delete from public.saved_posts;
  perform set_config('request.jwt.claims', '{}', true);
  assert (select count(*) from public.saved_page()) = 0, 'nor does somebody who is not signed in';
  perform set_config('request.jwt.claims', as_mitu, true);
  assert (select count(*) from public.saved_posts) = 2, 'and nobody else can empty it';

  perform set_config('role', 'postgres', true);
  update public.feed_posts set audience = 'private' where id = a;
  assert (select array_agg(post ->> 'body') from public.saved_page()) = array['second'], 'no longer for me: gone';
  insert into public.blocks (blocker_id, blocked_id) values (rafi, mitu);
  assert (select count(*) from public.saved_page()) = 0, 'blocked: gone';
  delete from public.blocks;
  update public.feed_posts set status = 'deleted' where id = b;
  assert (select count(*) from public.saved_page()) = 0, 'deleted: gone';

  -- bigger posts
  begin perform public.create_feed_post(null, repeat('a', 20001), 'public'); msg := 'accepted'; exception when raise_exception then msg := sqlerrm; end;
  assert msg like 'Keep the post under 20,000%', msg;
  a := public.create_feed_post(null, repeat('a', 20000), 'public');
  select jsonb_agg(jsonb_build_object('kind', 'video', 'path', mitu || '/' || a || '/' || i || '.mp4', 'low', mitu || '/' || a || '/' || i || '-s.jpg')) into files from generate_series(0, 30) i;
  begin perform public.attach_feed_media(a, files); msg := 'accepted'; exception when raise_exception then msg := sqlerrm; end;
  assert msg = 'Add 1 to 30 files', msg;
  perform public.attach_feed_media(a, files - 30);
  assert (select jsonb_array_length(media) from public.feed_posts where id = a) = 30, '30 videos';

  story := public.create_story(null, '', 'public');
  begin insert into public.saved_posts (user_id, post_id) values (mitu, story); exception when others then null; end;
  assert not public.can_save_post(story), 'stories are gone after a day: not for the list';
  foreach n in array array[60, 44] loop
    begin
      perform public.attach_feed_media(story, jsonb_build_array(jsonb_build_object('kind', 'video', 'path', mitu || '/' || story || '/0.mp4', 'parts',
        jsonb_build_array(jsonb_build_object('p', mitu || '/' || story || '/0.mp4', 's', 46), jsonb_build_object('p', mitu || '/' || story || '/0-2.mp4', 's', n)))));
      msg := 'accepted';
    exception when raise_exception then msg := sqlerrm; end;
    assert msg = case n when 60 then 'A video in a story can be 90 seconds long' else 'accepted' end, n || ': ' || msg;
  end loop;
end $$;
rollback;
