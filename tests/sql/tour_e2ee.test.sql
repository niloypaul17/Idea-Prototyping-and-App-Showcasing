-- Test of end-to-end encrypted tour chats (migration 20261212090000_tour_e2ee.sql): device keys,
-- claiming a key version once, sharing locked keys only with members' devices, a new key after
-- someone leaves, plain messages refused, notifications without the text.
-- One transaction, ROLLED BACK: nothing is kept.
-- Run: npx supabase db query --remote --yes -f tests/sql/tour_e2ee.test.sql  (no ERROR = pass)
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  today date := (now() at time zone 'Asia/Dhaka')::date;
  pub text := 'B' || repeat('A', 85) || 'A=';            -- shape of a 65-byte P-256 public key
  wrapped text := repeat('Q', 80);                        -- shape of iv + locked key
  enc text := 'e2e1:1:AAAAAAAAAAAAAAAA:' || repeat('Z', 40); -- shape of a locked message
  d_mitu uuid := gen_random_uuid(); d_rafi uuid := gen_random_uuid(); d_arif uuid := gen_random_uuid();
  t1 uuid; code text; v integer; failed boolean; n integer;
begin
  assert mitu is not null and rafi is not null and arif is not null, 'demo users missing';

  -- devices register their public keys
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.register_device_key(d_mitu, pub);
  failed := false;
  begin perform public.register_device_key(gen_random_uuid(), 'not a key'); exception when others then failed := true; end;
  assert failed, 'a key must look like a public key';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.register_device_key(d_rafi, pub);
  failed := false;
  begin perform public.register_device_key(d_mitu, pub); exception when others then failed := true; end;
  assert failed, 'nobody can take over another person''s device id';
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.register_device_key(d_arif, pub);

  -- Mitu plans a tour, Rafi joins
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  t1 := public.create_tour('Bandarban trip', 'Bandarban', today + 3, today + 4, null, null, null, null);
  select invite_code into code from public.tours where id = t1;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_tour(code);

  -- no key yet: a locked message for version 1 is refused
  failed := false;
  begin perform public.send_tour_message(t1, 'text', enc); exception when others then failed := true; end;
  assert failed, 'no key version yet';

  -- the first claim wins, the second gets nothing
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  v := public.claim_tour_key(t1, d_mitu);
  assert v = 1, 'Mitu makes key version 1';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert public.claim_tour_key(t1, d_rafi) is null, 'Rafi does not make a second one';
  failed := false;
  begin perform public.claim_tour_key(t1, d_mitu); exception when others then failed := true; end;
  assert failed, 'only with your own device';

  -- Mitu shares the locked key with both devices; Arif's device (not a member) is skipped
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  n := public.share_tour_key(t1, d_mitu, jsonb_build_array(
    jsonb_build_object('version', 1, 'device_id', d_mitu, 'wrapped', wrapped),
    jsonb_build_object('version', 1, 'device_id', d_rafi, 'wrapped', wrapped),
    jsonb_build_object('version', 1, 'device_id', d_arif, 'wrapped', wrapped),
    jsonb_build_object('version', 9, 'device_id', d_rafi, 'wrapped', wrapped)));
  assert n = 2, 'only members'' devices and existing versions';
  assert not exists (select 1 from public.tour_keys where device_id = d_arif), 'outsider gets no key';
  assert not exists (select 1 from public.tour_key_missing(t1) where device_id in (d_mitu, d_rafi)), 'nobody is missing a key';
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  failed := false;
  begin perform public.share_tour_key(t1, d_arif, '[]'::jsonb); exception when others then failed := true; end;
  assert failed, 'outsiders cannot share';

  -- what each person may read (row level security)
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform set_config('role', 'authenticated', true);
  -- (the demo account also has real chats, so: one key here, and never a key of someone else's device)
  assert (select count(*) from public.tour_keys where tour_id = t1) = 1, 'Rafi sees one locked key of this tour';
  assert not exists (select 1 from public.tour_keys k where not exists
    (select 1 from public.device_keys d where d.id = k.device_id and d.user_id = rafi)), 'Rafi sees only keys locked for Rafi''s own devices';
  assert (select count(*) from public.device_keys where id in (d_mitu, d_rafi, d_arif)) = 2,
    'Rafi sees device keys of tour mates, not of strangers';
  perform set_config('role', 'postgres', true);

  -- plain messages are refused, locked ones are sent; the notification has no text
  failed := false;
  begin perform public.send_tour_message(t1, 'text', '@mitu hello'); exception when others then failed := true; end;
  assert failed, 'a plain message is refused';
  perform public.send_tour_message(t1, 'text', enc, p_mentions => array[mitu]);
  assert (select body from public.notifications where user_id = mitu and link like '%' || t1::text || '%'
          order by created_at desc limit 1) = 'New message', 'the notification does not carry the message';
  failed := false;
  begin perform public.send_tour_message(t1, 'text', 'e2e1:7:AAAAAAAAAAAAAAAA:' || repeat('Z', 40));
  exception when others then failed := true; end;
  assert failed, 'a key version the tour does not have is refused';

  -- Rafi leaves: a new key is needed, and the next claim makes version 2
  delete from public.tour_members where tour_id = t1 and user_id = rafi; -- Rafi leaves (as in the app)
  assert (select key_rotate from public.tours where id = t1), 'leaving asks for a new key';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert public.claim_tour_key(t1, d_mitu) = 2, 'Mitu makes version 2';
  assert not (select key_rotate from public.tours where id = t1), 'done';
  n := public.share_tour_key(t1, d_mitu, jsonb_build_array(
    jsonb_build_object('version', 2, 'device_id', d_rafi, 'wrapped', wrapped)));
  assert n = 0, 'someone who left gets no new key';
end;
$$;

rollback;
