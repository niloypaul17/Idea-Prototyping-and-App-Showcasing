-- Tuition ads: what must be filled in, the private chat, the card in a post. ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  l uuid; job uuid; a uuid; p uuid; j jsonb; msg text;
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  insert into public.listings (kind, title, area, side, level, subjects, medium, days, rent, for_whom, work_mode)
  values ('tuition', 'Physics tutor for class ten', 'Kuril', 'wanted', 'ssc', '{Physics,Maths}', 'bangla', 4, 6000, 'female', 'onsite') returning id into l;
  begin
    insert into public.listings (kind, title, side, level, subjects, medium, days, for_whom, work_mode) values ('tuition', 'No pay named', 'teach', 'hsc', '{Maths}', 'any', 3, 'anyone', 'remote');
    msg := 'accepted';
  exception when check_violation then msg := 'refused'; end;
  assert msg = 'refused', 'a tuition ad names its pay';
  begin
    insert into public.listings (kind, title, field, work_mode, level) values ('job', 'A job with a class', 'design', 'remote', 'hsc'); msg := 'accepted';
  exception when check_violation then msg := 'refused'; end;
  assert msg = 'refused', 'only tuition has a class';
  insert into public.listings (kind, title, field, work_mode) values ('job', 'Shop assistant', 'other', 'onsite') returning id into job;

  -- the other person writes without a CV, both chat, and the links lead to the right page
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  a := public.apply_to_listing(l, 'I study physics and live near Kuril');
  begin perform public.apply_to_listing(job, 'hello'); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg = 'Please attach your CV as a PDF', 'a job still needs one';
  perform public.send_listing_message(a, 'Is Sunday fine?');
  perform set_config('role', 'postgres', true);
  assert (select link from public.notifications where user_id = mitu and title = 'New enquiry' order by created_at desc limit 1) = '/opportunities/' || l, 'new enquiry';
  assert (select link from public.notifications where user_id = mitu and kind = 'enquiry' order by created_at desc limit 1) = '/opportunities/' || l, 'message';

  -- the card
  j := public.event_card(jsonb_build_object('kind', 'tuition', 'ref', l));
  assert j ->> 'state' = 'open' and j ->> 'type' = 'wanted' and (j ->> 'rent')::int = 6000 and j ->> 'place' = 'Kuril', j::text;
  assert public.event_card(jsonb_build_object('kind', 'job', 'ref', l)) ->> 'state' = 'closed', 'tuition is not a job';
  assert public.event_card(jsonb_build_object('kind', 'job', 'ref', job)) ->> 'state' = 'open', 'jobs as before';
  insert into public.feed_posts (author_id, body, audience) values (rafi, 'look', 'public') returning id into p;
  perform public.set_post_extras(p, jsonb_build_object('event', jsonb_build_object('kind', 'tuition', 'ref', l, 'title', 'made up')), '{}');
  assert (select extras -> 'event' ->> 'title' from public.feed_posts where id = p) = 'Physics tutor for class ten', 'the name comes from the ad';
end $$;
rollback;
