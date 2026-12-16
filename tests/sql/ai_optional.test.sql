-- Run after migration 20261230110000. Everything is rolled back.
begin;
do $$
declare
  mitu uuid; rafi uuid; c uuid; a uuid; b uuid;
begin
  select id into mitu from auth.users where email = 'mitu.demo@haatmilao.test';
  select id into rafi from auth.users where email = 'rafi.demo@haatmilao.test';
  select circle_id into c from public.circle_members where user_id = mitu limit 1;
  insert into public.circles (name, kind, created_by) values ('Game test', 'game', mitu);
  insert into public.feed_posts (author_id, circle_id, body, audience, status) values (mitu, c, 'words only', 'public', 'pending') returning id into a;
  insert into public.feed_posts (author_id, circle_id, body, audience, status, media)
    values (mitu, c, 'with a photo', 'public', 'pending', '[{"path":"x","kind":"photo"}]') returning id into b;

  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  begin
    perform public.publish_unchecked(a);
    raise exception 'someone else published it';
  exception when others then assert sqlerrm = 'Post not found', sqlerrm;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  begin
    perform public.publish_unchecked(b);
    raise exception 'a photo went up unchecked';
  exception when others then assert sqlerrm = 'Post not found', sqlerrm;
  end;
  perform public.publish_unchecked(a);
  assert (select status = 'published' and not extras ? 'checked' from public.feed_posts where id = a), 'published without a tick';

  update public.feed_posts set scan_tries = 1 where id = b;
  update public.feed_posts set status = 'published' where id = b;
  assert (select extras ? 'checked' from public.feed_posts where id = b), 'checked posts get the tick';
end;
$$;
rollback;
