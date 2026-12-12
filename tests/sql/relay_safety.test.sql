-- Test of Relay safety (migration 20261216090000_relay_safety.sql): item rules, Trusted-only carriers,
-- photo proof at hand-overs, theft reports, freezing, and the admins' decision.
-- One transaction that is ROLLED BACK: nothing is kept.
-- Run: npx supabase db query --remote --yes -f tests/sql/relay_safety.test.sql (no ERROR = all passed)
begin;

do $$
declare
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test'); -- requester
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test'); -- carrier 1
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test'); -- carrier 2
  c uuid; ccode text; p uuid; hc text; res text; d uuid;
  failed boolean;
  hops jsonb;
  as_admin text := json_build_object('sub', mitu, 'email', 'admin.one@haatmilao.test')::text;
begin
  assert arif is not null and mitu is not null and rafi is not null, 'demo users missing';

  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  c := public.create_circle('Relay safety test circle', 'campus', 23.82, 90.42);
  ccode := (select code from public.circles where id = c);
  p := public.create_post(c, 'ask', 'relay', 'Send a book', '', null, 'normal', 2, 30, 'Kuril', 23.8201, 90.4201);
  perform public.set_relay_destination(p, 'Banani', 23.794, 90.404);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.join_circle(ccode);
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_circle(ccode);

  hops := jsonb_build_array(
    jsonb_build_object('carrier_id', mitu, 'pickup_label', 'Kuril', 'pickup_lat', 23.82, 'pickup_lng', 90.42,
      'drop_label', 'Mid', 'drop_lat', 23.81, 'drop_lng', 90.41, 'pickup_at', now(), 'drop_at', now() + interval '20 minutes'),
    jsonb_build_object('carrier_id', rafi, 'pickup_label', 'Mid', 'pickup_lat', 23.81, 'pickup_lng', 90.41,
      'drop_label', 'Banani', 'drop_lat', 23.794, 'drop_lng', 90.404, 'pickup_at', now() + interval '20 minutes', 'drop_at', now() + interval '40 minutes'));

  -- 1. No item yet: the relay can't be planned
  failed := false;
  begin perform public.store_relay_plan(p, hops); exception when others then failed := true; end;
  assert failed, 'a relay needs a declared item';

  -- 2. Item rules
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  failed := false;
  begin perform public.declare_relay_item(p, 'cash for rent', 100, p::text || '/a.jpg'); exception when others then failed := true; end;
  assert failed, 'cash is banned';
  failed := false;
  begin perform public.declare_relay_item(p, 'a book', 5000, p::text || '/a.jpg'); exception when others then failed := true; end;
  assert failed, 'too valuable';
  failed := false;
  begin perform public.declare_relay_item(p, 'a book', 100, 'other/a.jpg'); exception when others then failed := true; end;
  assert failed, 'the photo must belong to this relay';
  perform public.declare_relay_item(p, 'a book in a bag', 300, p::text || '/a.jpg');

  -- 3. Carriers must be Trusted (Mitu and Rafi are not vouched yet, unless they earned it)
  perform set_config('role', 'postgres', true);
  delete from public.trust_vouches where user_id in (mitu, rafi);
  insert into public.trust_strikes (user_id, reason) values (rafi, 'test'); -- Rafi: back to New
  insert into public.trust_vouches (user_id, level) values (mitu, 2);
  failed := false;
  begin perform public.store_relay_plan(p, hops); exception when others then failed := true; end;
  assert failed, 'a New person can''t carry';
  update public.trust_strikes set cleared = true where user_id = rafi;
  insert into public.trust_vouches (user_id, level) values (rafi, 2);
  perform public.store_relay_plan(p, hops);
  assert (select count(*) from public.relay_hops where post_id = p) = 2, 'a Trusted chain is stored';

  -- 4. Carriers say yes; first hand-over Arif -> Mitu needs a photo
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.accept_relay_hop((select id from public.relay_hops where post_id = p and hop_no = 1));
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.accept_relay_hop((select id from public.relay_hops where post_id = p and hop_no = 2));
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  hc := public.relay_handover_code(p);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  failed := false;
  begin perform public.relay_handover_confirm(p, hc, true, null); exception when others then failed := true; end;
  assert failed, 'a hand-over needs a photo';
  res := public.relay_handover_confirm(p, hc, true, p::text || '/h1.jpg');
  assert res = 'ok', 'hand-over with proof works';
  assert (select count(*) from public.relay_handovers where post_id = p) = 1, 'the proof is kept';
  assert (select status from public.relay_hops where post_id = p and hop_no = 1) = 'carrying', 'Mitu carries it now';

  -- 5. Arif reports theft: the relay freezes, Mitu (the holder) loses Trusted, nobody can hand over
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.report_theft(p, 'Mitu is not answering');
  assert (select relay_frozen from public.posts where id = p), 'the relay is frozen';
  assert public.trust_level(mitu) = 0, 'the holder is held at New while under review';
  failed := false;
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  begin perform public.relay_handover_code(p); exception when others then failed := true; end;
  assert failed, 'a frozen relay hands nothing over';
  failed := false;
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  begin perform public.report_theft(p, 'again'); exception when others then failed := true; end;
  assert failed, 'already frozen';

  -- 6. Only an admin decides. A normal person can't.
  d := (select id from public.relay_disputes where post_id = p);
  failed := false;
  begin perform public.admin_resolve_dispute(d, 'dismiss'); exception when others then failed := true; end;
  assert failed, 'a normal member can''t decide';

  -- 7. Admin confirms: relay cancelled, unpaid credits back to Arif, the strike stays
  perform set_config('request.jwt.claims', as_admin, true);
  perform public.admin_resolve_dispute(d, 'confirm');
  assert (select status from public.posts where id = p) = 'cancelled', 'confirmed: relay cancelled';
  assert not exists (select 1 from public.credit_ledger where post_id = p and user_id = arif and kind = 'refund'),
    'nothing was held, so nothing is refunded';
  assert public.trust_level(mitu) = 0, 'a confirmed dispute keeps the strike';

  -- 8. The admins' list shows it
  assert exists (select 1 from public.admin_relay_disputes() where id = d and status = 'confirmed'), 'listed for admins';
end;
$$;

rollback;
