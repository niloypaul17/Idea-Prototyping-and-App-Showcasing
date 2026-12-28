-- Somebody I blocked does not get into my event, does not see its card, cannot answer my ad or go on writing in its chat, and
-- their answers to my story are gone. ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test'); rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  t uuid; v_code text; ad uuid; old_ad uuid; chat uuid; story uuid; msg text; way text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  t := public.create_event('party', 'Blocked test', 'Somewhere', current_date + 5);
  select invite_code into v_code from public.tours where id = t;
  update public.tours set entry = 'open' where id = t;
  insert into public.listings (kind, title, rent, poster_id) values ('to_let', 'Room one', 5000, mitu) returning id into ad;
  insert into public.listings (kind, title, rent, poster_id) values ('to_let', 'Room two', 5000, mitu) returning id into old_ad;
  insert into public.feed_posts (author_id, body, audience, status, is_story, expires_at) values (mitu, 's', 'public', 'published', true, now() + interval '1 day') returning id into story;
  insert into public.story_answers (post_id, user_id, kind, body) values (story, rafi, 'question', 'hello');
  assert (select count(*) from public.story_answers_of(story)) = 1, 'the answer is there before';

  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  chat := public.apply_to_listing(old_ad, 'Is it free?');
  perform public.send_listing_message(chat, 'Hello');
  assert exists (select 1 from public.tour_preview(v_code)), 'the code works before';
  insert into public.blocks (blocker_id, blocked_id) values (mitu, rafi);

  foreach way in array array['join_event', 'join_tour'] loop
    begin
      if way = 'join_event' then perform public.join_event(v_code); else perform public.join_tour(v_code); end if;
      msg := 'got in';
    exception when others then msg := sqlerrm; end;
    assert msg = 'No event has this code' or msg = 'This event is over', way || ': ' || msg;
  end loop;
  assert not exists (select 1 from public.tour_members where tour_id = t and user_id = rafi), 'not a member';
  assert not exists (select 1 from public.tour_preview(v_code)), 'the code shows nothing';
  assert public.event_card(jsonb_build_object('kind', 'tour', 'ref', t)) = '{"state": "closed"}', 'the card shows nothing';
  assert public.event_card(jsonb_build_object('kind', 'to_let', 'ref', ad)) = '{"state": "closed"}', 'nor the card of the ad';
  begin perform public.apply_to_listing(ad, 'And this one?'); msg := 'accepted'; exception when others then msg := sqlerrm; end;
  assert msg = 'This listing is closed', msg;
  begin perform public.send_listing_message(chat, 'Hello?'); msg := 'accepted'; exception when others then msg := sqlerrm; end;
  assert msg = 'Chat not found', msg;

  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  begin perform public.send_listing_message(chat, 'No'); msg := 'accepted'; exception when others then msg := sqlerrm; end;
  assert msg = 'Chat not found', 'the other way round too: ' || msg;
  assert (select count(*) from public.story_answers_of(story)) = 0, 'answers of a blocked person are hidden';
end $$;
rollback;
