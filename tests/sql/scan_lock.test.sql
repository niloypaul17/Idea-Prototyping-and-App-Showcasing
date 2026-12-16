-- Run after migration 20261230100000. Everything is rolled back.
begin;
do $$
declare
  mitu uuid; rafi uuid; p uuid;
begin
  select id into mitu from auth.users where email = 'mitu.demo@haatmilao.test';
  select id into rafi from auth.users where email = 'rafi.demo@haatmilao.test';
  insert into public.feed_posts (author_id, circle_id, body, audience, status)
    values (mitu, (select circle_id from public.circle_members where user_id = mitu limit 1), 'lock test', 'public', 'pending')
    returning id into p;
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);

  assert public.unscanned_post(p::text), 'files allowed before the check';
  update public.feed_posts set extras = '{"location":"Library"}' where id = p;
  update public.feed_posts set scan_tries = 1 where id = p;
  assert not public.unscanned_post(p::text), 'no files once the check starts';

  begin
    update public.feed_posts set extras = '{"location":"changed"}' where id = p;
    raise exception 'extras changed during the check';
  exception when others then
    assert sqlerrm = 'This post is already being checked', sqlerrm;
  end;
  begin
    insert into public.post_mentions (post_id, user_id) values (p, rafi);
    raise exception 'tag added during the check';
  exception when others then
    assert sqlerrm = 'This post is already being checked', sqlerrm;
  end;

  update public.feed_posts set status = 'published' where id = p; -- the checker can still decide
end;
$$;
rollback;
