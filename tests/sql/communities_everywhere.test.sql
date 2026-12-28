-- Release 3: a feed for all my communities or one of them, posts without a community, and nothing leaks. ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  out_ uuid := (select id from auth.users where email = 'tanvir.demo@haatmilao.test');
  one uuid := gen_random_uuid(); two uuid := gen_random_uuid();
  inside uuid; pub uuid; free uuid; hand uuid; mine uuid; s_in uuid; s_free uuid; s_me uuid;
  tab text; failed boolean; r record;
begin
  perform set_config('role', 'postgres', true);
  delete from public.follows; delete from public.handshake_links; delete from public.feed_posts;
  insert into public.circles (id, name) values (one, 'One'), (two, 'Two');
  insert into public.circle_members (circle_id, user_id) values (one, mitu), (one, rafi), (two, mitu), (two, arif);
  insert into public.handshake_links (a_id, b_id, requested_by, status) values (least(mitu, rafi), greatest(mitu, rafi), mitu, 'accepted');
  insert into public.follows (follower_id, followee_id, status) values (arif, mitu, 'accepted'), (rafi, mitu, 'accepted');

  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  inside := public.create_feed_post(one, 'inside', 'community');
  pub := public.create_feed_post(one, 'for everyone', 'public');
  free := public.create_feed_post(null, 'no community', 'public');
  hand := public.create_feed_post(null, 'handshakes', 'handshake');
  mine := public.create_feed_post(null, 'only me', 'private');
  failed := false;
  begin perform public.create_feed_post(null, 'x', 'community'); exception when others then failed := true; end;
  assert failed, 'a community post needs a community';
  failed := false;
  begin perform public.create_story(null, 'x', 'community'); exception when others then failed := true; end;
  assert failed, 'a community story needs a community';
  failed := false;
  begin insert into public.feed_posts (author_id, circle_id, audience) values (mitu, null, 'community'); exception when check_violation then failed := true; end;
  assert failed, 'the table refuses it too';
  s_in := public.create_story(one, 'in', 'community');
  s_free := public.create_story(null, 'free', 'public');
  s_me := public.create_story(null, 'me', 'private');
  update public.feed_posts set status = 'published', media = '[{"path": "x", "kind": "photo"}]' where author_id = mitu;

  -- someone outside: nothing meant for the community, in no tab, by no link, in no story
  perform set_config('request.jwt.claims', json_build_object('sub', out_)::text, true);
  foreach tab in array array['public', 'following', 'handshake', 'community'] loop
    assert not exists (select 1 from public.feed_page(tab) f where f.id in (inside, hand, mine)), tab || ': nothing private with All';
    assert not exists (select 1 from public.feed_page(tab, one)), tab || ': a community I am not in is empty';
  end loop;
  assert not exists (select 1 from public.feed_page('public', p_post => inside)), 'nor by its link';
  assert (select array_agg(f.id order by f.id) from public.feed_page('public') f) = (select array_agg(x order by x) from unnest(array[pub, free]) x), 'public: the two public ones';
  assert (select array_agg(s.id) from public.stories_list() s) = array[s_free], 'of the stories only the public one';
  assert not exists (select 1 from public.stories_list(one)), 'no stories of a community I am not in';

  -- a member who is a follower too, but not a handshake: arif is in Two
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  assert not exists (select 1 from public.feed_page('public', two)), 'nothing was posted in Two';
  assert not exists (select 1 from public.feed_page('following') f where f.id in (inside, hand, mine)), 'following shows only what I may see';
  assert exists (select 1 from public.feed_page('following') f where f.id = free), 'a post without a community reaches followers';
  assert not exists (select 1 from public.feed_page('handshake')), 'no handshakes yet';

  -- a member and a handshake
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert exists (select 1 from public.feed_page('public', one) f where f.id = inside), 'public in One: every post there I may see';
  assert not exists (select 1 from public.feed_page('public', one) f where f.id = free), 'and only what was posted there';
  assert exists (select 1 from public.feed_page('public') f where f.id = inside), 'with All too';
  assert exists (select 1 from public.feed_page('handshake') f where f.id = hand), 'handshakes tab';
  assert not exists (select 1 from public.feed_page('following')), 'a handshake is not listed twice, even when followed';
  assert not exists (select 1 from public.feed_page('public') f where f.id = mine), 'only me stays only me';
  assert exists (select 1 from public.feed_page('community', one) f where f.id = inside), 'the old scope still answers';
  assert (select count(*) from public.stories_list()) = 2 and (select array_agg(s.id) from public.stories_list(one) s) = array[s_in], 'stories follow the choice';

  -- a private account: strangers see nothing, blocked people neither
  perform set_config('role', 'postgres', true);
  update public.profiles set is_private = true where id = mitu;
  perform set_config('request.jwt.claims', json_build_object('sub', out_)::text, true);
  assert not exists (select 1 from public.feed_page('public')) and not exists (select 1 from public.stories_list()), 'a private account is closed';
  update public.profiles set is_private = false where id = mitu;
  insert into public.blocks (blocker_id, blocked_id) values (mitu, out_);
  assert not exists (select 1 from public.feed_page('public')) and not exists (select 1 from public.stories_list()), 'a blocked person sees nothing';

  -- the author sees their own private things
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert exists (select 1 from public.feed_page('public') f where f.id = mine) and exists (select 1 from public.stories_list() s where s.id = s_me), 'only me: me';

  -- where am I active?
  select * into r from public.my_top_community() limit 1;
  assert r.circle_id = one and r.activity >= 2, 'the community I post in comes first';
  assert (select count(*) from public.my_top_community()) = (select count(*) from public.circle_members where user_id = mitu), 'every community of mine is in the list';

  -- a community that is deleted takes only its own posts along
  perform set_config('role', 'postgres', true);
  insert into public.app_admins (email) values ('mitu.demo@haatmilao.test') on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'email', 'mitu.demo@haatmilao.test')::text, true);
  perform public.admin_delete_circle(one);
  assert not exists (select 1 from public.feed_posts where id = inside), 'posts for the community go with it';
  assert (select circle_id is null from public.feed_posts where id = pub), 'a public post stays';
end $$;
rollback;
