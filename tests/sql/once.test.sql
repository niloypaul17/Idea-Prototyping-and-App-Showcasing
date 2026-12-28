-- Tapped twice, posted once: a second row with the same key is refused, and the first one is found again. ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  k uuid := '11111111-2222-4333-8444-555555555555'; a uuid; b uuid; msg text;
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  assert public.client_key() is null, 'no header, no key';
  perform set_config('request.headers', '{"x-client-key":"not a key"}', true);
  assert public.client_key() is null, 'nonsense is no key';
  perform set_config('request.headers', json_build_object('x-client-key', k)::text, true);
  a := public.create_feed_post(null, 'once', 'private');
  begin perform public.create_feed_post(null, 'once', 'private'); msg := 'twice'; exception when unique_violation then msg := 'refused'; end;
  assert msg = 'refused', 'the second tap';
  assert public.already_made(k) = a, 'the first one is found';
  -- the same key in another table, or from another person, is another thing
  b := public.create_event('other', 'Evening walk');
  assert b is not null, 'event';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  assert public.already_made(k) is null, 'nobody finds the posts of others';
  assert public.create_feed_post(null, 'mine', 'private') is not null, 'rafi with the same key';
  -- without a key as often as one likes
  perform set_config('request.headers', '{}', true);
  perform public.create_feed_post(null, 'a', 'private');
  perform public.create_feed_post(null, 'a', 'private');
end $$;
rollback;
