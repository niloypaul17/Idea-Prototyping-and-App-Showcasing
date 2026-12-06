-- Test of migration 20261212093000_tour_files_upload.sql: a tour member can upload a locked chat
-- file into the tour's folder; an outsider and a deactivated member cannot.
-- One transaction, ROLLED BACK: nothing is kept.
-- Run: npx supabase db query --remote --yes -f tests/sql/tour_files.test.sql  (no ERROR = pass)
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  arif uuid := (select id from auth.users where email = 'arif.demo@haatmilao.test');
  today date := (now() at time zone 'Asia/Dhaka')::date;
  t1 uuid; failed boolean;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  t1 := public.create_tour('Files trip', 'Sylhet', today, today + 1, null, null, null, null);

  -- as the app does it: the signed-in role, row level security on
  perform set_config('role', 'authenticated', true);
  insert into storage.objects (bucket_id, name, owner_id)
  values ('tour-files', t1::text || '/' || gen_random_uuid()::text || '.bin', mitu::text);
  assert (select count(*) from storage.objects where bucket_id = 'tour-files' and name like t1::text || '/%') = 1,
    'a member uploads a locked file';
  assert not public.i_am_banned(), 'the app may ask about itself';

  perform set_config('request.jwt.claims', json_build_object('sub', arif)::text, true);
  failed := false;
  begin
    insert into storage.objects (bucket_id, name, owner_id)
    values ('tour-files', t1::text || '/' || gen_random_uuid()::text || '.bin', arif::text);
  exception when others then failed := true; end;
  assert failed, 'an outsider cannot upload into the tour folder';
  perform set_config('role', 'postgres', true);

  -- a deactivated member cannot upload
  insert into public.bans (user_id, reason) values (mitu, 'test');
  perform set_config('request.jwt.claims', json_build_object('sub', mitu)::text, true);
  perform set_config('role', 'authenticated', true);
  failed := false;
  begin
    insert into storage.objects (bucket_id, name, owner_id)
    values ('tour-files', t1::text || '/' || gen_random_uuid()::text || '.bin', mitu::text);
  exception when others then failed := true; end;
  assert failed, 'a deactivated account cannot upload';
  perform set_config('role', 'postgres', true);
end;
$$;

rollback;
