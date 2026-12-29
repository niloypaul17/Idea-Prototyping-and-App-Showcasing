-- A shared link without an account: only what is public, and only through the server.
begin;
do $$
declare mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test'); c uuid := (select circle_id from public.circle_members where user_id = mitu limit 1);
  pub uuid; com uuid; job uuid; h uuid; v jsonb;
begin
  insert into public.feed_posts (author_id, circle_id, body, audience, status, published_at) values (mitu, c, 'for all', 'public', 'published', now()) returning id into pub;
  insert into public.feed_posts (author_id, circle_id, body, audience, status, published_at) values (mitu, c, 'for us', 'community', 'published', now()) returning id into com;
  perform set_config('request.jwt.claims', '', true); -- nobody is signed in
  v := public.shared_view('feed', pub::text);
  assert v ->> 'body' = 'for all' and v ->> 'author_name' = 'Mitu Rahman' and (v ->> 'comment_count')::int = 0, 'a public post';
  assert not v ? 'circle_id', 'not where it was posted';
  assert public.shared_view('feed', com::text) is null, 'a community post stays closed';
  assert public.shared_view('feed', 'not-an-id') is null and public.shared_view('people', mitu::text) is null, 'nothing else';
  update public.profiles set is_private = true where id = mitu;
  assert public.shared_view('feed', pub::text) is null, 'a private account';
  update public.profiles set is_private = false where id = mitu;
  update public.feed_posts set status = 'hidden' where id = pub;
  assert public.shared_view('feed', pub::text) is null, 'hidden after reports';

  insert into public.listings (kind, title, details, poster_id) values ('job', 'Shop helper', 'Mornings only', mitu) returning id into job;
  v := public.shared_view('listing', job::text);
  assert v -> 'card' ->> 'title' = 'Shop helper' and v ->> 'details' = 'Mornings only' and v -> 'event' ->> 'kind' = 'job', 'a job';
  update public.listings set active = false where id = job;
  assert public.shared_view('listing', job::text) is null, 'a closed job';

  select id into h from public.posts where status = 'open' and hidden_at is null and expires_at > now() limit 1;
  if h is not null then
    update public.posts set open_nearby = false where id = h;
    assert public.shared_view('help', h::text) is null, 'a request for members';
  end if;
  assert not has_function_privilege('anon', 'public.shared_view(text,text)', 'execute')
    and not has_function_privilege('authenticated', 'public.shared_view(text,text)', 'execute'), 'only the server';
end $$;
rollback;
