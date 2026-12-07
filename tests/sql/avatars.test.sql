-- profiles.avatar may only point inside the owner's own folder (rolled back)
begin;
do $$
declare me uuid; other uuid;
begin
  select id into me from public.profiles order by created_at limit 1;
  select id into other from public.profiles where id <> me order by created_at limit 1;
  update public.profiles set avatar = me::text || '/abc12345.jpg' where id = me;
  begin
    update public.profiles set avatar = other::text || '/abc12345.jpg' where id = me;
    raise exception 'FAILED: a photo in someone else''s folder was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set avatar = me::text || '/../x.jpg' where id = me;
    raise exception 'FAILED: a strange path was accepted';
  exception when check_violation then null;
  end;
  update public.profiles set avatar = null where id = me;
  raise notice 'avatars: all checks passed';
end $$;
rollback;
