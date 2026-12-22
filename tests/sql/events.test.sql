-- Test of Events (migration 20270102090000_events.sql). ROLLED BACK.
-- Run: npx supabase db query --linked --yes -f tests/sql/events.test.sql  (no ERROR = pass)
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  today date := (now() at time zone 'Asia/Dhaka')::date;
  party uuid; study uuid; tour uuid; code text; failed boolean; a uuid; b uuid; r record;
begin
  assert mitu is not null and rafi is not null, 'demo users missing';
  assert not exists (select 1 from public.tours where event_type = 'tour' and start_date is null), 'old groups are tours with dates';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  party := public.create_event('party', 'Birthday', 'Banani', today + 3, null, 23.79, 90.40, null, 5000);
  study := public.create_event('study', 'Physics lab report', null, today, today + 200);
  perform public.create_event('other', 'Football on Friday');
  assert (select end_date = start_date and budget = 5000 from public.tours where id = party), 'a party is one day unless said';

  failed := false; begin perform public.create_event('party', 'No day'); exception when others then failed := true; end;
  assert failed, 'a party needs a day';
  failed := false; begin perform public.create_event('direct', 'Sneaky'); exception when others then failed := true; end;
  assert failed, 'nobody makes a private chat this way';
  failed := false; begin perform public.create_event('other', 'Long one', null, today, today + 60); exception when others then failed := true; end;
  assert failed, 'only study projects may last over 30 days';
  failed := false; begin insert into public.tours (created_by, title, invite_code) values (mitu, 'No place', 'ZZTEST01'); exception when others then failed := true; end;
  assert failed, 'a tour still needs a place and dates';

  -- join, answer, head count
  select invite_code into code from public.tours where id = party;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  select * into r from public.tour_preview(code);
  assert r.event_type = 'party' and r.members = 1 and not r.joined, 'the invite says it is a party';
  failed := false; begin perform public.rsvp_event(party, 'going'); exception when others then failed := true; end;
  assert failed, 'only members answer';
  perform public.join_tour(code);
  perform public.rsvp_event(party, 'going', 2, 'No beef');
  assert (select sum(1 + extra_guests) from public.tour_members where tour_id = party and rsvp = 'going') = 4, '2 people and 2 guests';
  perform public.rsvp_event(party, 'no', 2);
  assert (select extra_guests from public.tour_members where tour_id = party and user_id = rafi) = 0, 'not coming brings nobody';
  failed := false; begin perform public.rsvp_event(party, 'going', 21); exception when others then failed := true; end;
  assert failed, 'at most 20 guests';

  -- items and their order
  insert into public.tour_items (tour_id, kind, text, qty, unit, created_by) values (party, 'food', 'Biryani', 1, 'plate', rafi) returning id into a;
  insert into public.tour_items (tour_id, kind, text, created_by) values (party, 'task', 'Buy balloons', rafi) returning id into b;
  perform public.reorder_event_items(party, array[b, a]);
  assert (select position from public.tour_items where id = b) = 1 and (select position from public.tour_items where id = a) = 2, 'order saved';
  failed := false; begin insert into public.tour_items (tour_id, kind, text, url, created_by) values (party, 'link', 'x', 'javascript:alert(1)', rafi); exception when others then failed := true; end;
  assert failed, 'only web links';
  failed := false; begin perform public.reorder_event_items(study, array[a]); exception when others then failed := true; end;
  assert failed, 'only members reorder';
  failed := false; begin perform public.reorder_tour_checkpoints(party, array[a]); exception when others then failed := true; end;
  assert failed, 'a plain member cannot reorder the map';
  perform public.reorder_my_events(array[party]);
  assert (select position from public.tour_members where tour_id = party and user_id = mitu) is null, 'my order is mine only';

  -- no points for a party, even when it is over and everyone confirms
  update public.tours set start_date = today, end_date = today where id = party;
  failed := false; begin perform public.confirm_tour_done(party); exception when others then failed := sqlerrm = 'Only tours earn Shabash points'; end;
  assert failed, 'a party cannot earn points';

  -- a private chat cannot be opened with a code
  update public.tours set event_type = 'direct', direct_key = 'test', start_date = null, end_date = null where id = study returning invite_code into code;
  assert not exists (select 1 from public.tour_preview(code)), 'no preview of a private chat';
  failed := false; begin perform public.join_tour(code); exception when others then failed := true; end;
  assert failed, 'no joining a private chat';

  -- the old way to make a tour still works
  tour := public.create_tour('Old app', 'Sylhet', today + 1, today + 2, null, null, null, null);
  assert (select event_type from public.tours where id = tour) = 'tour', 'create_tour makes a tour';
end;
$$;
rollback;
