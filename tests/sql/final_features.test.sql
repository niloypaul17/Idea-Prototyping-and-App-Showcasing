-- Test of the 11 Dec migrations: private profile rules (18+, Bangladeshi mobile, city, terms),
-- the sign-up copy in handle_new_user, appeals, tour chat roles, mentions, checkpoints and indexes.
-- One transaction, ROLLED BACK: nothing is kept.
-- Run: npx supabase db query --remote --yes -f tests/sql/final_features.test.sql  (no ERROR = pass)
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  nusrat uuid := (select id from auth.users where email = 'nusrat.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  today date := (now() at time zone 'Asia/Dhaka')::date;
  newbie uuid := gen_random_uuid();
  t1 uuid; code text; m uuid; cp uuid; failed boolean;
  enc text := 'e2e1:1:AAAAAAAAAAAAAAAA:' || repeat('Z', 40); -- chats are end-to-end encrypted (tour_e2ee)
begin
  assert mitu is not null and rafi is not null and nusrat is not null and arif is not null, 'demo users missing';

  -- ---------- private profile ----------
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  failed := false;
  begin perform public.save_private_profile('Mitu Rahman', today - 365 * 10, '+8801712345678', 'Dhaka', 'v1');
  exception when others then failed := true; end;
  assert failed, 'under 18 is refused';
  failed := false;
  begin perform public.save_private_profile('Mitu Rahman', date '2000-01-01', '+8801212345678', 'Dhaka', 'v1');
  exception when others then failed := true; end;
  assert failed, '012 is not a Bangladeshi mobile prefix';
  failed := false;
  begin perform public.save_private_profile('Mitu Rahman', date '2000-01-01', '+8801712345678', 'Atlantis', 'v1');
  exception when others then failed := true; end;
  assert failed, 'unknown city is refused';
  failed := false;
  begin perform public.save_private_profile('<script>', date '2000-01-01', '+8801712345678', 'Dhaka', 'v1');
  exception when others then failed := true; end;
  assert failed, 'a name with tags is refused';
  perform public.save_private_profile('Mitu  Rahman', date '2000-01-01', '+8801712345678', 'Sylhet', 'v2');
  assert (select city from public.profile_private where user_id = mitu) = 'Sylhet', 'details saved';
  assert (select full_name from public.profiles where id = mitu) = 'Mitu Rahman', 'name tidied';
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  failed := false;
  begin perform public.save_private_profile('Rafi Hasan', date '2000-01-01', '+8801712345678', 'Dhaka', 'v1');
  exception when others then failed := true; end;
  assert failed, 'one mobile number per account';
  failed := false;
  begin perform public.set_theme('purple'); exception when others then failed := true; end;
  assert failed, 'only the six themes';
  perform public.set_theme('blue');
  assert (select theme from public.profile_private where user_id = rafi) = 'blue', 'theme saved';

  -- ---------- sign-up copies valid details, and skips bad ones ----------
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (newbie, 'newbie@example.com',
          jsonb_build_object('full_name', 'New Person', 'birth_date', '1999-05-05',
                             'phone', '+8801812345678', 'city', 'Khulna', 'terms_version', 'v1'),
          'authenticated', 'authenticated');
  assert (select city from public.profile_private where user_id = newbie) = 'Khulna', 'sign-up details copied';
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (gen_random_uuid(), 'kid@example.com',
          jsonb_build_object('full_name', 'Kid', 'birth_date', today::text,
                             'phone', '+8801912345678', 'city', 'Khulna', 'terms_version', 'v1'),
          'authenticated', 'authenticated');
  assert (select count(*) from public.profile_private p join auth.users u on u.id = p.user_id
          where u.email = 'kid@example.com') = 0, 'a child''s details are not saved (asked again)';

  -- ---------- appeals ----------
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  failed := false;
  begin perform public.send_appeal('hello'); exception when others then failed := true; end;
  assert failed, 'active accounts do not appeal';
  insert into public.bans (user_id, reason) values (arif, 'test');
  perform public.send_appeal('Please look again');
  perform public.send_appeal('Second');
  perform public.send_appeal('Third');
  failed := false;
  begin perform public.send_appeal('Fourth'); exception when others then failed := true; end;
  assert failed, 'three a day';
  delete from public.bans where user_id = arif;

  -- ---------- tour chat ----------
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  t1 := public.create_tour('Sylhet trip', 'Sylhet', today + 1, today + 2, null, null, null, null);
  select invite_code into code from public.tours where id = t1;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  perform public.join_tour(code);
  perform set_config('request.jwt.claims', json_build_object('sub', nusrat)::text, true);
  perform public.join_tour(code);
  update public.tours set key_version = 1 where id = t1; -- a key exists (made by an app)

  -- a non-member can't write
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  failed := false;
  begin perform public.send_tour_message(t1, 'text', enc); exception when others then failed := true; end;
  assert failed, 'outsiders cannot post';

  -- Rafi mentions Mitu (and Arif, who is not in the tour: ignored)
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  m := public.send_tour_message(t1, 'text', enc, p_mentions => array[mitu, arif]);
  assert (select mentions from public.tour_messages where id = m) = array[mitu], 'only members are mentioned';
  assert (select count(*) from public.notifications where user_id = mitu and kind = 'mention') >= 1, 'Mitu notified';
  assert not exists (select 1 from public.notifications where user_id = arif and link like '%' || t1::text || '%'), 'Arif not notified';
  m := public.send_tour_message(t1, 'text', enc, p_all => true);
  assert (select count(*) from public.notifications where kind = 'everyone' and link like '%' || t1::text || '%') = 2,
    '@everyone reaches the other two';
  failed := false;
  begin perform public.send_tour_message(t1, 'image', enc, p_file_path => 'elsewhere/x.jpg', p_mime => 'image/jpeg');
  exception when others then failed := true; end;
  assert failed, 'files only from this tour''s folder';

  -- roles: a member can't cancel, remove or promote
  failed := false;
  begin perform public.cancel_tour(t1); exception when others then failed := true; end;
  assert failed, 'only the admin cancels';
  failed := false;
  begin perform public.remove_tour_member(t1, nusrat); exception when others then failed := true; end;
  assert failed, 'members do not remove people';

  -- the admin makes Rafi a moderator; he removes a member but not the admin, and can't cancel
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.set_tour_role(t1, rafi, 'moderator');
  perform set_config('request.jwt.claims', json_build_object('sub', rafi)::text, true);
  failed := false;
  begin perform public.remove_tour_member(t1, mitu); exception when others then failed := true; end;
  assert failed, 'a moderator cannot remove the admin';
  perform public.remove_tour_member(t1, nusrat);
  assert not exists (select 1 from public.tour_members where tour_id = t1 and user_id = nusrat), 'member removed';
  failed := false;
  begin perform public.cancel_tour(t1); exception when others then failed := true; end;
  assert failed, 'a moderator cannot cancel';

  -- map: checkpoint, check-in links to it
  cp := public.add_tour_checkpoint(t1, 'Ratargul', 25.0010, 91.9230);
  assert public.tour_checkin(t1, 25.0050, 91.9250) is not null, 'checked in';
  assert (select checkpoint_id from public.tour_checkins where tour_id = t1) = cp, 'linked to the near checkpoint';
  failed := false;
  begin perform public.tour_checkin(t1, 40.0, 70.0); exception when others then failed := true; end;
  assert failed, 'only inside Bangladesh';

  -- the admin clears the chat and cancels
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform public.clear_tour_chat(t1);
  assert not exists (select 1 from public.tour_messages where tour_id = t1), 'chat cleared';
  perform public.cancel_tour(t1);
  assert (select status from public.tours where id = t1) = 'cancelled', 'cancelled';

  -- ---------- every foreign key has an index ----------
  assert not exists (
    select 1 from pg_constraint c
    where c.contype = 'f' and cardinality(c.conkey) = 1 and c.connamespace = 'public'::regnamespace
      and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
  ), 'foreign keys indexed';
end;
$$;

rollback;
