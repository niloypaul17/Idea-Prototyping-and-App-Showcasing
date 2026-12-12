-- Test of Shabash and the no-credits rules (migration 20261217090000_kudos_trust.sql).
-- ROLLED BACK. Run: npx supabase db query --remote --yes -f tests/sql/kudos_trust.test.sql (no ERROR = pass)
begin;

do $$
declare
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test'); -- asks
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test'); -- helps
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  c uuid; ccode text; p uuid; w uuid; hc text; failed boolean; before_bal integer; k jsonb;
begin
  -- Arif has NO credits at all and can still ask (nothing is spent)
  perform set_config('role', 'postgres', true);
  update public.profiles set credits = 0 where id = arif;
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  c := public.create_circle('Shabash test circle', 'campus', 23.82, 90.42);
  ccode := (select code from public.circles where id = c);
  p := public.create_post(c, 'ask', 'study', 'Help me with C', '', null, 'normal', 3, 15, 'Library', 23.8201, 90.4201);
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.join_circle(ccode);
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_circle(ccode);

  -- women-only is still enforced after the rewrite
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  w := public.create_post(c, 'ask', 'study', 'Women only', '', null, 'normal', 1, 15, 'Library', 23.8201, 90.4201,
    false, null, true, '', null, null);
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  failed := false;
  begin perform public.accept_post(w, 'browse'); exception when others then failed := true; end;
  assert failed, 'women-only still refuses a man';

  -- accepting costs nothing; the asker still has 0
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  select credits into before_bal from public.profiles where id = mitu;
  perform public.accept_post(p, 'browse');
  assert (select credits from public.profiles where id = arif) = 0, 'nothing is held or spent';

  -- kudos not allowed before the help is done, or by the helper
  failed := false;
  begin perform public.give_kudos(p, 'thanks', 'x'); exception when others then failed := true; end;
  assert failed, 'no kudos before done';

  -- handshake: Mitu earns points, the post is done
  hc := public.start_handshake(p);
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  perform public.confirm_handshake(p, hc);
  assert (select status from public.posts where id = p) = 'done', 'the help is done';
  assert (select credits from public.profiles where id = mitu) >= before_bal + 1, 'the helper earned points';
  assert (select credits from public.profiles where id = arif) = 0, 'the asker still paid nothing';

  -- Shabash: only the asker, once, no phone numbers, only listed stickers
  assert public.can_give_kudos(p), 'the asker can say thanks';
  failed := false;
  begin perform public.give_kudos(p, 'thanks', 'call me 01712345678'); exception when others then failed := true; end;
  assert failed, 'no phone numbers in a note';
  failed := false;
  begin perform public.give_kudos(p, 'confetti', 'x'); exception when others then failed := true; end;
  assert failed, 'only listed stickers';
  perform public.give_kudos(p, 'lifesaver', 'Explained pointers in 10 minutes');
  assert not public.can_give_kudos(p), 'once only';
  failed := false;
  begin perform public.give_kudos(p, 'kind', 'again'); exception when others then failed := true; end;
  assert failed, 'a second card for the same help is refused';
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  failed := false;
  begin perform public.give_kudos(p, 'kind', 'thanks back'); exception when others then failed := true; end;
  assert failed, 'the helper can''t give herself kudos or thank the asker';
  k := public.kudos_for(mitu);
  assert (k ->> 'total')::int >= 1 and (k -> 'stickers' ->> 'lifesaver')::int >= 1, 'her kudos show';
  assert exists (select 1 from public.kudos_board(c) where user_id = mitu and cards = 1), 'she is on the weekly board';

  -- trust can't be farmed: lots of helps for ONE person is not Trusted
  perform set_config('role', 'postgres', true);
  delete from public.trust_vouches where user_id = rafi;
  delete from public.trust_strikes where user_id = rafi;
  update public.profiles set helps_given = 20, rating_sum = 100, rating_count = 20,
    created_at = now() - interval '60 days' where id = rafi;
  assert public.trust_level(rafi) < 2, 'high counts from few people are not Trusted';

  assert (select (public.my_trust_progress() ->> 'level')::int >= 0), 'progress works';
end;
$$;

rollback;
