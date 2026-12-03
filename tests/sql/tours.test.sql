-- Test of Tours (migration 20261205090000_tours.sql): create, join, and the credit rules of
-- confirm_tour_done. Everything runs in one transaction that is ROLLED BACK: nothing is kept.
-- Dates are moved into the past by hand to "finish" a tour.
-- Run: npx supabase db query --remote -f tests/sql/tours.test.sql
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  nusrat uuid := (select id from auth.users where email = 'nusrat.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  today date := (now() at time zone 'Asia/Dhaka')::date;
  t1 uuid; t2 uuid; t3 uuid;
  code text;
  r jsonb;
  bal0 integer; bal1 integer;
  failed boolean;
begin
  assert mitu is not null and rafi is not null and nusrat is not null and arif is not null, 'demo users missing';

  -- "act as" someone: auth.uid() reads request.jwt.claims (set before each step below)
  -- 1. Mitu plans a tour for tomorrow
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  t1 := public.create_tour('Sajek weekend', 'Sajek Valley', today + 1, today + 2, 'Kuril bus stop', 23.82, 90.42, null);
  select invite_code into code from public.tours where id = t1;
  assert length(code) = 8, 'an 8-letter invite code';
  assert (select role from public.tour_members where tour_id = t1 and user_id = mitu) = 'owner', 'creator is the owner';

  -- a tour can't start in the past
  failed := false;
  begin
    perform public.create_tour('Old trip', 'Cox''s Bazar', today - 3, today - 1, null, null, null, null);
  exception when others then failed := true;
  end;
  assert failed, 'no tours that already started';

  -- 2. Rafi and Nusrat join with the code (lower case works too); joining twice is harmless
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert public.join_tour(lower(code)) = t1, 'join returns the tour';
  assert public.join_tour(code) = t1, 'joining again is fine';
  perform set_config('request.jwt.claims', json_build_object('sub', nusrat)::text, true);
  perform public.join_tour(code);
  assert (select count(*) from public.tour_members where tour_id = t1) = 3, 'three members';

  -- 3. Not over yet: can't confirm
  failed := false;
  begin
    perform public.confirm_tour_done(t1);
  exception when others then failed := true;
  end;
  assert failed, 'confirming before the end date fails';

  -- the tour "happens": dates in the past, everyone joined before it started
  perform set_config('request.jwt.claims', '{}', true); -- moving dates = maintenance, not a user
  update public.tours set start_date = today - 3, end_date = today - 1 where id = t1;
  update public.tour_members set joined_at = now() - interval '6 days' where tour_id = t1;

  -- Arif is not a member: can't confirm
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  failed := false;
  begin
    perform public.confirm_tour_done(t1);
  exception when others then failed := true;
  end;
  assert failed, 'only members confirm';

  -- 4. Mitu confirms: 1 of 3 is not more than half, nothing paid yet
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  select credits into bal0 from public.profiles where id = mitu;
  r := public.confirm_tour_done(t1);
  assert r ->> 'status' = 'planning' and (r ->> 'paid_me')::int = 0, 'one confirmation is not enough';

  -- 5. Rafi confirms: 2 of 3 -> done; Mitu and Rafi get +2, Nusrat (not confirmed) nothing yet
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  r := public.confirm_tour_done(t1);
  assert r ->> 'status' = 'done' and (r ->> 'paid_me')::int = 2, 'majority finishes the tour and pays';
  select credits into bal1 from public.profiles where id = mitu;
  assert bal1 = bal0 + 2, 'Mitu paid 2 when the tour finished';
  assert not exists (select 1 from public.credit_ledger where user_id = nusrat and tour_id = t1), 'Nusrat not paid before confirming';

  -- 6. Nusrat confirms late: paid too; Mitu confirming again pays nothing more
  perform set_config('request.jwt.claims', json_build_object('sub', nusrat)::text, true);
  assert (public.confirm_tour_done(t1) ->> 'paid_me')::int = 2, 'late confirmer paid';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert (public.confirm_tour_done(t1) ->> 'paid_me')::int = 0, 'no double pay';
  assert (select count(*) from public.credit_ledger where tour_id = t1 and kind = 'tour') = 3, 'three payments in all';

  -- 7. Another finished tour within 30 days: same people get no more tour credits
  t2 := public.create_tour('Bandarban', 'Bandarban', today + 1, today + 1, null, null, null, null);
  select invite_code into code from public.tours where id = t2;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_tour(code);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.join_tour(code);
  perform set_config('request.jwt.claims', '{}', true); -- moving dates = maintenance, not a user
  update public.tours set start_date = today - 2, end_date = today - 1 where id = t2;
  update public.tour_members set joined_at = now() - interval '5 days' where tour_id = t2;
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.confirm_tour_done(t2);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  r := public.confirm_tour_done(t2);
  assert r ->> 'status' = 'done', 'second tour done';
  assert (r ->> 'paid_me')::int = 2, 'Arif had no tour credits this month: paid';
  assert not exists (select 1 from public.credit_ledger where user_id = mitu and tour_id = t2), 'Mitu: one tour reward per 30 days';

  -- 8. Joined after the tour started: not paid (his earlier tour reward is cleared so only this rule counts)
  update public.tour_members set joined_at = now() where tour_id = t2 and user_id = rafi;
  delete from public.credit_ledger where kind = 'tour' and user_id = rafi;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert (public.confirm_tour_done(t2) ->> 'paid_me')::int = 0, 'late joiner not paid';

  -- 9. Two people only: a finished tour pays nothing
  perform set_config('request.jwt.claims', json_build_object('sub', nusrat)::text, true);
  t3 := public.create_tour('Day out', 'Gazipur', today + 1, today + 1, null, null, null, null);
  select invite_code into code from public.tours where id = t3;
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.join_tour(code);
  perform set_config('request.jwt.claims', '{}', true); -- moving dates = maintenance, not a user
  update public.tours set start_date = today - 2, end_date = today - 1 where id = t3;
  update public.tour_members set joined_at = now() - interval '5 days' where tour_id = t3;
  delete from public.credit_ledger where kind = 'tour' and user_id in (nusrat, arif); -- clear the 30-day cap
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.confirm_tour_done(t3);
  perform set_config('request.jwt.claims', json_build_object('sub', nusrat)::text, true);
  r := public.confirm_tour_done(t3);
  assert r ->> 'status' = 'planning' and (r ->> 'paid_me')::int = 0, 'a tour needs 3 people for credits';

  raise notice 'tours: all checks passed';
end;
$$;

rollback;
