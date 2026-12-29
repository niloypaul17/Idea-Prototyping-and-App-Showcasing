-- Only the author changes a post, only words and audience, and the blur and the photos stay.
begin;
do $$
declare mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test'); rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  p uuid; other uuid; why text; r record;
begin
  insert into public.feed_posts (author_id, body, audience, status, media, extras, scan_tries, published_at)
    values (mitu, 'Old #lake', 'public', 'published', '[{"path":"x","kind":"photo"}]', '{"blur":"sexual"}', 1, now()) returning id into p;
  insert into public.circles (name, kind, created_by) values ('Not hers', 'club', rafi) returning id into other;
  delete from public.circle_members where circle_id = other and user_id = mitu;

  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  begin perform public.edit_feed_post(p, 'Mine now', 'public'); why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'Post not found', why;

  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  perform public.edit_feed_post(p, ' New #river ', 'handshake');
  select * into r from public.feed_posts where id = p;
  assert r.body = 'New #river' and r.audience = 'handshake' and r.tags = array['river'], 'words, audience, hashtags';
  assert r.extras ? 'edited' and r.extras ->> 'blur' = 'sexual' and jsonb_array_length(r.media) = 1, 'the rest stays';
  begin perform public.edit_feed_post(p, 'x', 'community', other); why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'Join this community first', why;
  begin update public.feed_posts set body = 'around it' where id = p; why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'This post is already being checked', why;

  update public.feed_posts set status = 'hidden' where id = p;
  begin perform public.edit_feed_post(p, 'x', 'public'); why := 'done'; exception when others then why := sqlerrm; end;
  assert why = 'Post not found', 'a reported post cannot be changed before an admin looked';
  assert not has_function_privilege('anon', 'public.edit_feed_post(uuid,text,text,uuid,jsonb,jsonb)', 'execute');
end $$;
rollback;
