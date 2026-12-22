-- Uploads work: a signed-in person can add a file (every upload checks ALL the rules on storage.objects, so one
-- broken rule stops them all), but not in someone else's folder. Rolled back.
begin;
select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = 'mitu.demo@haatmilao.test'), 'role', 'authenticated')::text, true);
set local role authenticated;
insert into storage.objects (bucket_id, name, owner) values ('avatars', auth.uid()::text || '/abcdefgh12.jpg', auth.uid());
do $$ begin
  begin
    insert into storage.objects (bucket_id, name) values ('avatars', gen_random_uuid()::text || '/abcdefgh12.jpg');
    raise exception 'TEST FAILED: a file landed in someone else''s folder';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('feed-media', auth.uid()::text || '/' || gen_random_uuid()::text || '/1.jpg');
    raise exception 'TEST FAILED: a file was added to a post that is not mine';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
