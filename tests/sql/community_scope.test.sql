-- Test of community scope (migration 20261222090000_community_scope.sql). ROLLED BACK.
-- Run: npx supabase db query --remote --yes -f tests/sql/community_scope.test.sql (no ERROR = pass)
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  c_in uuid; c_out uuid; g uuid; failed boolean; folder text;
  theme jsonb := '{"bg":"#101820","accent":"#ff7a00"}';
begin
  perform set_config('role', 'postgres', true);
  select circle_id into c_in from public.circle_members where user_id = mitu limit 1;
  select id into c_out from public.circles where id not in (select circle_id from public.circle_members where user_id = mitu) limit 1;
  assert c_in is not null, 'demo user is in a community';
  folder := mitu::text || '/' || gen_random_uuid()::text;
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  g := public.submit_game(null, 'Scope Test', '', 'A small game.', 'puzzle', array['web'], '{}', '1.0', theme, null, '{}', folder || '/g.html', null, null, null, null);

  perform public.set_game_community(g, c_in);
  assert (select circle_id from public.hub_games where id = g) = c_in, 'a member can tag their own community';
  perform public.set_game_community(g, null);
  assert (select circle_id from public.hub_games where id = g) is null, 'null means open to everyone';

  if c_out is not null then
    failed := false;
    begin perform public.set_game_community(g, c_out); exception when others then failed := true; end;
    assert failed, 'a non-member cannot tag a community';
  end if;

  -- a listing: tagging my community works, someone else's is refused
  perform set_config('role', 'authenticated', true);
  insert into public.listings (poster_id, kind, title, org, details, circle_id)
    select mitu, kind, 'Scope job', 'Me', 'Test', c_in from public.listings limit 1;
  if c_out is not null then
    failed := false;
    begin
      insert into public.listings (poster_id, kind, title, org, details, circle_id)
        select mitu, kind, 'Bad scope', 'Me', 'Test', c_out from public.listings limit 1;
    exception when others then failed := true; end;
    assert failed, 'a non-member cannot tag a listing';
  end if;
  perform set_config('role', 'postgres', true);
end $$;
rollback;
