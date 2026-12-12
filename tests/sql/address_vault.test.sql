-- Test of the Address Vault and Trust Levels (migration 20261215090000_address_vault.sql).
-- One transaction that is ROLLED BACK: nothing is kept. Visibility checks run as the normal
-- signed-in role ("authenticated"), because the database owner skips row level security.
-- Run: npx supabase db query --remote --yes -f tests/sql/address_vault.test.sql (no ERROR = all passed)
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  c uuid;
  ccode text;
  p uuid;
  w uuid;
  failed boolean;
begin
  assert mitu is not null and rafi is not null and arif is not null, 'demo users missing';

  -- Arif asks in a circle only Arif, Mitu and Rafi join
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  c := public.create_circle('Vault test circle', 'campus', 23.82, 90.42);
  ccode := (select code from public.circles where id = c); -- read now: later the rules hide it
  p := public.create_post(c, 'ask', 'study', 'Vault ask', '', null, 'normal', 1, 15,
    'Near the gate', 23.8201, 90.4201, false, null, false, 'AIUB main gate', 23.8205, 90.4205);
  assert (select meet_label from public.posts where id = p) = 'AIUB main gate', 'meet point saved';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.join_circle(ccode);

  -- Mitu accepts. She is matched, but must NOT see the exact spot
  perform public.accept_post(p, 'browse');
  perform set_config('role', 'authenticated', true);
  assert not exists (select 1 from public.post_locations where post_id = p),
    'a matched helper does not see the exact spot';
  assert exists (select 1 from public.posts where id = p), 'she still sees the post and meet point';

  -- Arif sees his own spot, and can share it with Mitu only
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  assert exists (select 1 from public.post_locations where post_id = p), 'the author sees the spot';
  failed := false;
  begin perform public.share_spot(p, rafi); exception when others then failed := true; end;
  assert failed, 'only the matched helper can be given the spot';
  perform public.share_spot(p, mitu);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert exists (select 1 from public.post_locations where post_id = p), 'a shared spot is visible';

  -- Rafi (not matched, not shared) never sees it
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  assert not exists (select 1 from public.post_locations where post_id = p), 'a stranger never sees it';

  -- Arif hides it again
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.hide_spot(p, mitu);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert not exists (select 1 from public.post_locations where post_id = p), 'hidden again';
  failed := false;
  begin perform public.hide_spot(p, mitu); exception when others then failed := true; end;
  assert failed, 'only the author can hide or share';

  -- An expired grant stops working
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.share_spot(p, mitu);
  update public.spot_grants set expires_at = now() - interval '1 minute' where post_id = p;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  assert not exists (select 1 from public.post_locations where post_id = p), 'expired grant: hidden';

  -- A person with an open strike is back to New and can't be given the spot
  perform set_config('role', 'postgres', true);
  insert into public.trust_strikes (user_id, reason) values (mitu, 'test');
  assert public.trust_level(mitu) = 0, 'a strike puts the person at New';
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform set_config('role', 'authenticated', true);
  failed := false;
  begin perform public.share_spot(p, mitu); exception when others then failed := true; end;
  assert failed, 'a New person can''t be given the exact spot';

  -- Women-only: a man can't accept it. (Gender is self-declared in private_details.)
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  w := public.create_post(c, 'ask', 'study', 'Women only ask', '', null, 'normal', 1, 15,
    'Library', 23.8202, 90.4202, false, null, true, '', null, null);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_circle(ccode);
  failed := false;
  begin perform public.accept_post(w, 'browse'); exception when others then failed := true; end;
  assert failed, 'a man can''t accept a women-only request';

  -- The old public drop-off columns are gone from posts
  assert not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'posts' and column_name in ('dest_lat', 'dest_lng')
  ), 'exact drop-off is no longer on the post';
end;
$$;

rollback;
