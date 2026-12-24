-- Test of recorded trips (migration 20270106090000_tour_trips.sql). ROLLED BACK.
-- Run: npx supabase db query --linked --yes -f tests/sql/tour_trips.test.sql  (no ERROR = pass)
begin;
create temp table t_ids (k text primary key, id uuid);
grant select, insert on t_ids to authenticated;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  today date := (now() at time zone 'Asia/Dhaka')::date;
  parts jsonb := '[{"m":"walk","p":[[90.4,23.8,0],[90.41,23.8,600]]},{"m":"bus","p":[[90.41,23.8,600],[90.6,23.9,2400]]}]';
  summary jsonb := '[{"mode":"walk","metres":1000,"seconds":600},{"mode":"bus","metres":22000,"seconds":1800}]';
  tour uuid; party uuid; trip uuid; other uuid; code text; msg text; bad jsonb; failed boolean;
begin
  assert mitu is not null and rafi is not null, 'demo users missing';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  tour := public.create_tour('Trip test', 'Sajek', today, today + 2, null, null, null, null);
  party := public.create_event('party', 'Party test', 'Banani', today + 3);
  trip := public.add_tour_trip(tour, now() - interval '1 hour', parts, summary);
  assert (select user_id from public.tour_trips where id = trip) = mitu, 'the maker is the person signed in';

  msg := ''; begin perform public.add_tour_trip(party, now(), parts, summary); exception when others then msg := sqlerrm; end;
  assert msg = 'Only tours have a trip map', 'not in a party: ' || msg;

  -- wrong or too big
  foreach bad in array array[
    '[]', '{}', 'null', '[{"m":"plane","p":[[90,23,0],[91,23,1]]}]', '[{"m":"walk","p":[[90,23,0]]}]', '[{"p":[[90,23,0],[91,23,1]]}]',
    '[{"m":"walk","p":[[90,23],[91,23]]}]', '[{"m":"walk","p":[["90",23,0],[91,23,1]]}]', '[{"m":"walk","p":[[290,23,0],[91,23,1]]}]',
    '[{"m":"walk","p":"x"}]', '[{"m":"walk","p":[[90,23,0],[91,23,1]],"note":"hello"}]', '[7]']::jsonb[] loop
    failed := false; begin perform public.add_tour_trip(tour, now(), bad, summary); exception when others then failed := true; end;
    assert failed, 'accepted: ' || bad::text;
  end loop;
  select jsonb_build_array(jsonb_build_object('m', 'walk', 'p', jsonb_agg(jsonb_build_array(90.4, 23.8, n)))) into bad from generate_series(1, 501) n;
  failed := false; begin perform public.add_tour_trip(tour, now(), bad, summary); exception when others then failed := true; end;
  assert failed, 'more than 500 points';
  failed := false; begin perform public.add_tour_trip(tour, now(), parts, '[{"mode":"walk","metres":-5,"seconds":1}]'); exception when others then failed := true; end;
  assert failed, 'a distance below zero';
  failed := false; begin perform public.add_tour_trip(tour, now() + interval '2 days', parts, summary); exception when others then failed := true; end;
  assert failed, 'a trip from the future';

  for i in 1..9 loop perform public.add_tour_trip(tour, now(), parts, summary); end loop;
  msg := ''; begin perform public.add_tour_trip(tour, now(), parts, summary); exception when others then msg := sqlerrm; end;
  assert msg like 'You can share up to 10 trips%', 'ten each: ' || msg;

  -- somebody who is not in the tour
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  msg := ''; begin perform public.add_tour_trip(tour, now(), parts, summary); exception when others then msg := sqlerrm; end;
  assert msg = 'You are not in this tour', 'outsiders cannot add: ' || msg;
  insert into t_ids values ('tour', tour), ('mitu', mitu), ('rafi', rafi), ('mitu trip', trip);
end $$;

-- the table itself, as a normal signed-in person
set local role authenticated;
do $$
declare tour uuid := (select id from t_ids where k = 'tour'); failed boolean; n integer;
begin
  assert (select count(*) from public.tour_trips where tour_id = tour) = 0, 'an outsider reads nothing';
  failed := false;
  begin insert into public.tour_trips (tour_id, started_at, parts, summary) values (tour, now(), '[]', '[]'); exception when others then failed := true; end;
  assert failed, 'nobody writes past the checks';
end $$;
reset role;
do $$
declare tour uuid := (select id from t_ids where k = 'tour'); rafi uuid := (select id from t_ids where k = 'rafi');
begin
  perform public.join_tour((select invite_code from public.tours where id = tour));
  insert into t_ids values ('rafi trip', public.add_tour_trip(tour, now(), '[{"m":"boat","p":[[90,23,0],[90.1,23,900]]}]', '[{"mode":"boat","metres":10000,"seconds":900}]'));
end $$;
set local role authenticated;
do $$
declare tour uuid := (select id from t_ids where k = 'tour'); n integer; failed boolean := false;
begin
  assert (select count(*) from public.tour_trips where tour_id = tour) = 11, 'a member reads all';
  delete from public.tour_trips where id = (select id from t_ids where k = 'mitu trip');
  get diagnostics n = row_count;
  assert n = 0, 'nobody deletes the trip of another person';
  begin update public.tour_trips set started_at = now(); exception when others then failed := true; end;
  assert failed, 'a trip is never changed';
end $$;
reset role;
do $$
declare tour uuid := (select id from t_ids where k = 'tour'); rafi uuid := (select id from t_ids where k = 'rafi'); mitu uuid := (select id from t_ids where k = 'mitu');
begin
  perform public.leave_tour(tour);
  assert not exists (select 1 from public.tour_trips where user_id = rafi and tour_id = tour), 'leaving takes the trips along';
  assert (select count(*) from public.tour_trips where tour_id = tour) = 10, 'only their own';
end $$;
select set_config('request.jwt.claims', json_build_object('sub', (select id from t_ids where k = 'mitu'))::text, true);
set local role authenticated;
do $$
declare n integer;
begin
  delete from public.tour_trips where id = (select id from t_ids where k = 'mitu trip');
  get diagnostics n = row_count;
  assert n = 1, 'the maker deletes their own';
end $$;
reset role;
do $$
declare tour uuid := (select id from t_ids where k = 'tour');
begin
  delete from public.tours where id = tour;
  assert not exists (select 1 from public.tour_trips where tour_id = tour), 'gone with the tour';
end $$;
rollback;
