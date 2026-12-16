-- Test of the profile passport and post extras (migrations 20261229090000 and 20261229100000). ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  circ uuid := gen_random_uuid();
  tour uuid := gen_random_uuid();
  p uuid; failed boolean; n integer; j jsonb;
begin
  insert into public.circles (id, name) values (circ, 'Extras test');
  insert into public.circle_members (circle_id, user_id) values (circ, mitu), (circ, rafi);

  -- links: https only; the new fields cannot be written or read directly
  assert public.valid_links('[{"label":"Site","url":"https://example.org/a"}]'), 'https link ok';
  assert not public.valid_links('[{"label":"x","url":"javascript:alert(1)"}]'), 'no javascript links';
  assert not public.valid_links('[{"label":"x","url":"http://example.org"}]'), 'no http';
  assert not has_column_privilege('authenticated', 'public.profiles', 'bio', 'update'), 'bio is checked before saving';
  assert not has_column_privilege('authenticated', 'public.profiles', 'links', 'update'), 'links too';
  assert not has_column_privilege('authenticated', 'public.profiles', 'links', 'select'), 'links read only through profile_view';
  assert not has_function_privilege('authenticated', 'public.save_profile_public(uuid,text,text,text,jsonb,text)', 'execute'), 'only the checker saves';

  -- private account: strangers get no links
  perform public.save_profile_public(mitu, 'hello', 'AIUB', 'Dhaka', '[{"label":"Site","url":"https://example.org"}]', null);
  update public.profiles set is_private = true where id = mitu;
  delete from public.follows where followee_id = mitu;
  delete from public.handshake_links where mitu in (a_id, b_id);
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  select links into j from public.profile_view(mitu);
  assert j = '[]'::jsonb, 'private links hidden';

  -- extras
  assert public.hashtags('Go #Tour #tour #x #ঢাকা') @> array['tour', 'ঢাকা'] and cardinality(public.hashtags('#tour #Tour')) = 1, 'hashtags';
  assert not public.valid_overlays('[{"t":"text","x":2,"y":0,"s":1}]'), 'off stage';
  assert not public.valid_overlays('[{"t":"script","x":0,"y":0,"s":1}]'), 'unknown kind';
  insert into public.tours (id, created_by, title, destination, start_date, end_date, invite_code)
  values (tour, mitu, 'Extras tour', 'Sylhet', current_date + 5, current_date + 6, 'XT' || upper(substr(md5(tour::text), 1, 6)));
  insert into public.tour_members (tour_id, user_id, role) values (tour, mitu, 'owner') on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  p := public.create_feed_post(circ, 'Join us #sylhet', 'public');
  perform public.set_post_extras(p, jsonb_build_object('location', 'Sylhet', 'event', jsonb_build_object('kind', 'tour', 'ref', tour)), array[rafi]);
  failed := false;
  begin perform public.set_post_extras(p, '{"location":"Again"}', null); exception when others then failed := true; end;
  assert failed, 'extras are set once';
  assert (select tags from public.feed_posts where id = p) = array['sylhet'], 'tag stored';
  select count(*) into n from public.notifications where user_id = rafi and title = 'You were tagged';
  perform public.set_feed_status(p, 'published', '');
  assert (select count(*) from public.notifications where user_id = rafi and title = 'You were tagged') = n + 1, 'tag notice after the check';

  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  -- mitu is private and rafi does not follow: rafi cannot see the post or ask
  failed := false;
  begin perform public.request_tour_join(p); exception when others then failed := true; end;
  assert failed, 'private author: no request';
  update public.profiles set is_private = false where id = mitu;
  perform public.request_tour_join(p);
  assert (select social ->> 'tour' from public.feed_page('public', p_post => p)) = 'asked', 'asked';
  assert (select count(*) from public.feed_page('tag', p_tag => 'sylhet') where id = p) = 1, 'tag feed';
  failed := false;
  begin perform public.respond_tour_request(tour, rafi, true); exception when others then failed := true; end;
  assert failed, 'you cannot let yourself in';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.respond_tour_request(tour, rafi, true);
  assert exists (select 1 from public.tour_members where tour_id = tour and user_id = rafi), 'added';
end $$;
rollback;
