-- Test of migrations 20261212091000_google_later_age13.sql and 20261212092000_city_optional.sql: a Google account starts with only the terms
-- accepted (details come later), and the minimum age is 13.
-- One transaction, ROLLED BACK: nothing is kept.
-- Run: npx supabase db query --remote --yes -f tests/sql/google_later.test.sql  (no ERROR = pass)
begin;

do $$
declare
  newbie uuid := gen_random_uuid();
  today date := (now() at time zone 'Asia/Dhaka')::date;
  failed boolean;
begin
  -- a Google sign-up: no birth date, mobile or city in the metadata
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (newbie, 'google.person@example.com', jsonb_build_object('full_name', 'Google Person'),
          'authenticated', 'authenticated');
  assert not exists (select 1 from public.profile_private where user_id = newbie), 'nothing private yet';

  perform set_config('request.jwt.claims', json_build_object('sub', newbie)::text, true);
  failed := false;
  begin perform public.accept_terms('anything'); exception when others then failed := true; end;
  assert failed, 'only a real terms version';
  perform public.accept_terms('2026-12-07');
  assert (select terms_version from public.profile_private where user_id = newbie) = '2026-12-07', 'terms recorded';
  assert (select phone is null and city is null and birth_date is null
          from public.profile_private where user_id = newbie), 'details can come later';
  perform public.set_theme('teal');
  assert (select theme from public.profile_private where user_id = newbie) = 'teal', 'settings work before details';

  -- later, in Settings: 13 is old enough, 12 is not
  failed := false;
  begin perform public.save_private_profile('Google Person', today - interval '12 years', '+8801912345678', 'Dhaka', '2026-12-07');
  exception when others then failed := true; end;
  assert failed, 'under 13 is refused';
  perform public.save_private_profile('Google Person', (today - interval '14 years')::date, '+8801912345678', 'Dhaka', '2026-12-07');
  assert (select city from public.profile_private where user_id = newbie) = 'Dhaka', 'a 14-year-old can add details';

  -- the city is optional (20261212092000_city_optional.sql); an unknown one is refused
  perform public.save_private_profile('Google Person', (today - interval '14 years')::date, '+8801912345678', '', '2026-12-07');
  assert (select city is null from public.profile_private where user_id = newbie), 'city left empty';
  failed := false;
  begin perform public.save_private_profile('Google Person', date '2000-01-01', '+8801912345678', 'Atlantis', '2026-12-07');
  exception when others then failed := true; end;
  assert failed, 'an unknown city is refused';

  -- an email sign-up without a city still keeps the birth date and mobile
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (gen_random_uuid(), 'nocity@example.com',
          jsonb_build_object('full_name', 'No City', 'birth_date', '2001-01-01',
                             'phone', '+8801512345678', 'terms_version', '2026-12-07'),
          'authenticated', 'authenticated');
  assert (select p.phone from public.profile_private p join auth.users u on u.id = p.user_id
          where u.email = 'nocity@example.com') = '+8801512345678', 'sign-up without a city is kept';
end;
$$;

rollback;
