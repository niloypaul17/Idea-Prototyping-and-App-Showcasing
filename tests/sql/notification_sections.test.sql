-- Run after migration 20261230090000. Everything is rolled back.
begin;
do $$
declare
  mitu uuid; rafi uuid; p uuid; before int;
begin
  select id into mitu from auth.users where email = 'mitu.demo@haatmilao.test';
  select id into rafi from auth.users where email = 'rafi.demo@haatmilao.test';
  insert into public.feed_posts (author_id, circle_id, body, audience, status)
    values (mitu, (select circle_id from public.circle_members where user_id = mitu limit 1), 'notice test', 'public', 'published')
    returning id into p;
  select count(*) into before from public.notifications where user_id = mitu;

  insert into public.feed_reactions (post_id, user_id, kind) values (p, rafi, 'like');
  delete from public.feed_reactions where post_id = p and user_id = rafi;
  insert into public.feed_reactions (post_id, user_id, kind) values (p, rafi, 'love');
  assert (select count(*) from public.notifications where user_id = mitu) = before + 1, 'one reaction notice a day';

  delete from public.follows where follower_id = rafi and followee_id = mitu;
  insert into public.follows (follower_id, followee_id) values (rafi, mitu);
  assert (select count(*) from public.notifications where user_id = mitu and title = 'New follower') >= 1, 'follower notice';

  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  perform public.share_post(p);
  perform public.share_post(p);
  assert (select count(*) from public.notifications where user_id = mitu and kind = 'share' and link = '/feed/' || p::text) = 1, 'one share notice';

  assert not has_function_privilege('authenticated', 'public.notify_once(uuid,uuid,text,text,text,text)', 'execute'), 'no sending notices by hand';
end;
$$;
rollback;
