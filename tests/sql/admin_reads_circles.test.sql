-- A main admin can open any circle's admin screen, also one they are not a member of:
-- they can read its name, members and announcements. An ordinary member of another circle still can't.
-- One transaction, ROLLED BACK. Run: npx supabase db query --remote --yes -f tests/sql/admin_reads_circles.test.sql
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  as_admin text := json_build_object('sub', mitu, 'email', 'arnob.admin@haatmilao.test')::text;
  as_mitu text := json_build_object('sub', mitu, 'email', 'mitu.demo@haatmilao.test')::text;
  other uuid;
  n int;
begin
  -- setup (owner): Arif makes a circle Mitu is not in, and posts an announcement there
  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  other := public.create_circle('Arif test club', 'club');
  perform public.post_announcement(other, 'Club meets at 5');
  perform set_config('role', 'authenticated', true);

  -- a main admin (not a member) reads it
  perform set_config('request.jwt.claims', as_admin, true);
  select count(*) into n from public.circles where id = other;
  assert n = 1, 'main admin should see the circle';
  select count(*) into n from public.circle_members where circle_id = other;
  assert n = 1, 'main admin should see its members, got ' || n;
  select count(*) into n from public.circle_announcements where circle_id = other;
  assert n = 1, 'main admin should see its announcements';

  -- the same person without the admin email does not
  perform set_config('request.jwt.claims', as_mitu, true);
  select count(*) into n from public.circle_members where circle_id = other;
  assert n = 0, 'an ordinary non-member must not see the members';
  select count(*) into n from public.circle_announcements where circle_id = other;
  assert n = 0, 'an ordinary non-member must not see the announcements';
end $$;

rollback;
