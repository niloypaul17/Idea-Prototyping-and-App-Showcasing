-- Open, private and old events; asking, declining, withdrawing; what a card shows. ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  circ uuid := gen_random_uuid(); other uuid := gen_random_uuid();
  t uuid; code text; p uuid; j jsonb; h uuid; l uuid; msg text;
begin
  insert into public.circles (id, name) values (circ, 'Private test'), (other, 'Their own');
  insert into public.circle_members (circle_id, user_id) values (circ, mitu), (circ, rafi), (other, mitu);
  delete from public.notifications; delete from public.tour_join_requests; delete from public.handshake_links;
  update public.tours set status = 'cancelled' where created_by = mitu;
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  t := public.create_event('party', 'Rooftop dinner', 'House 12, Road 5', current_date + 5);
  select invite_code into code from public.tours where id = t;
  assert (select entry from public.tours where id = t) = 'old', 'nothing opens by itself';

  -- private: the preview keeps the place and the number of people to itself, the code only asks
  perform public.set_event_entry(t, 'private', circ);
  assert (select circle_id is null from public.tours where id = t), 'a private event is in no list';
  p := public.create_feed_post(null, 'come!', 'public');
  perform public.set_post_extras(p, jsonb_build_object('event', jsonb_build_object('kind', 'tour', 'ref', t, 'title', 'a lie', 'place', 'House 12')), null);
  update public.feed_posts set status = 'published' where id = p;
  assert (select extras -> 'event' ->> 'title' = 'Rooftop dinner' and not (extras -> 'event' ? 'place') from public.feed_posts where id = p), 'title from the row, no place';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  assert (select destination is null and members is null and title = 'Rooftop dinner' and owner_first_name <> '' and entry = 'private' and not asked from public.tour_preview(code)), 'preview';
  select social -> 'card' into j from public.feed_page('public', p_post => p);
  assert j ->> 'state' = 'ask' and not (j ? 'place') and j ? 'by', 'card: ' || j;
  begin perform public.join_tour(code); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg like 'This event is private%', 'the old way in is refused: ' || msg;
  begin perform public.enter_event(t, false); msg := ''; exception when insufficient_privilege then msg := 'no'; end;
  assert msg = 'no', 'the inner function cannot be called';
  assert public.join_event(p_code => code) ->> 'state' = 'asked' and public.join_event(p_post => p) ->> 'state' = 'asked', 'both ways ask';
  assert (select asked from public.tour_preview(code)), 'waiting';
  assert (select count(*) from public.tours where id = t) = 0, 'still outside';
  -- taking it back and asking again rings once
  perform public.withdraw_join(t);
  assert not (select asked from public.tour_preview(code)), 'withdrawn';
  perform set_config('role', 'postgres', true);
  perform public.join_event(p_code => code);
  assert (select count(*) from public.notifications where title = 'Join request' and user_id = mitu and actor_id = rafi) = 1, 'the admin still has the request, once, after take back and ask again';
  update public.tour_join_requests set created_at = now() - interval '2 hours', status = 'withdrawn' where tour_id = t;
  perform public.join_event(p_code => code);
  assert (select count(*) from public.notifications where title = 'Join request' and user_id = mitu and actor_id = rafi) = 1, 'later it rings again and takes the place of the old one';

  -- a no: told, a day of waiting, three times at most
  for i in 1..3 loop
    perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
    assert (select count(*) from public.tour_requests(t)) = 1, 'the admin sees the request';
    perform public.respond_tour_request(t, rafi, false);
    perform public.respond_tour_request(t, rafi, false);
    perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
    begin perform public.join_event(p_code => code); msg := ''; exception when others then msg := sqlerrm; end;
    assert msg = case when i < 3 then 'The admin said no. You can ask again after 24 hours.' else 'The admin said no three times. You cannot ask again.' end, i || ': ' || msg;
    update public.tour_join_requests set declined_at = now() - interval '25 hours', created_at = now() - interval '25 hours' where tour_id = t;
    if i < 3 then
      delete from public.notifications where user_id = mitu and title = 'Join request';
      perform public.request_tour_join(p);
      assert (select count(*) from public.notifications where user_id = mitu and title = 'Join request' and actor_id = rafi) = 1, 'the admin hears of each later request';
    end if;
  end loop;
  assert (select count(*) from public.notifications where user_id = rafi and title = 'Not this time' and link = '/events') = 3, 'told each time, once';

  -- a yes
  update public.tour_join_requests set declines = 0, status = 'asked' where tour_id = t;
  begin perform public.respond_tour_request(t, rafi, true); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg like 'Only the admin%', 'nobody lets himself in';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  perform public.respond_tour_request(t, rafi, true);
  assert exists (select 1 from public.tour_members where tour_id = t and user_id = rafi), 'inside';

  -- open, in a community: listed without the code, a tap joins; a removed person waits a day
  perform public.set_event_entry(t, 'open', circ);
  perform public.remove_tour_member(t, rafi);
  begin perform public.set_event_entry(t, 'open', gen_random_uuid()); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg = 'You are not in this community', msg;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  assert (select count(*) from public.open_events(circ)) = 1 and (select count(*) from public.open_events()) = 1 and (select count(*) from public.open_events(other)) = 0, 'in the list';
  assert not (select to_jsonb(x)::text like '%' || code || '%' from public.open_events(circ) x), 'without the code';
  begin perform public.join_event(p_tour => t); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg like 'The admin said no.%', 'removed a moment ago';
  delete from public.tour_join_requests;
  select social -> 'card' into j from public.feed_page('public', p_post => p);
  assert j ->> 'state' = 'join' and j ->> 'place' = 'House 12, Road 5', 'an open one says where';
  assert public.join_event(p_post => p) ->> 'state' = 'joined', 'one tap';
  begin perform public.set_event_entry(t, 'private'); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg = 'Only the admin can change this', msg;
  update public.tours set status = 'cancelled' where id = t;
  select social -> 'card' into j from public.feed_page('public', p_post => p);
  assert j ->> 'state' = 'closed', 'over: no button';

  -- help: only my own, and people outside its community get only the title
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  insert into public.posts (author_id, circle_id, type, category, title, body, credits, minutes, approx_lat, approx_lng) values (mitu, other, 'ask', 'study', 'Calculus before Sunday', 'secret details', 1, 30, 23.8, 90.4) returning id into h;
  p := public.create_feed_post(null, 'help me', 'public');
  perform public.set_post_extras(p, jsonb_build_object('event', jsonb_build_object('kind', 'help', 'ref', h)), null);
  update public.feed_posts set status = 'published' where id = p;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  select social -> 'card' into j from public.feed_page('public', p_post => p);
  assert j ->> 'state' = 'members' and j ->> 'community' = 'Their own' and j::text not like '%secret%', 'help: ' || j;
  p := public.create_feed_post(null, 'not mine', 'public');
  begin perform public.set_post_extras(p, jsonb_build_object('event', jsonb_build_object('kind', 'help', 'ref', h)), null); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg = 'You can only share your own open request', msg;

  -- a job: real title, closed when it is switched off
  insert into public.listings (kind, title, org, area, field, work_mode, paid, details, poster_id) values ('job', 'Shop assistant', 'Corner shop', 'Kuril', 'other', 'onsite', true, 'x', rafi) returning id into l;
  perform public.set_post_extras(p, jsonb_build_object('event', jsonb_build_object('kind', 'job', 'ref', l, 'title', 'Director')), null);
  assert (select extras -> 'event' ->> 'title' = 'Shop assistant' and public.event_card(extras -> 'event') ->> 'state' = 'mine' from public.feed_posts where id = p), 'job';
  assert public.event_card(jsonb_build_object('kind', 'to_let', 'ref', l)) ->> 'state' = 'closed', 'a job is no room';
  update public.listings set active = false where id = l;
  assert public.event_card(jsonb_build_object('kind', 'job', 'ref', l)) ->> 'state' = 'closed', 'switched off';
  assert public.event_card('{"kind":"game","ref":"relay-rush"}') is null and public.event_card(null) is null, 'our own games need no row';
end $$;
rollback;
