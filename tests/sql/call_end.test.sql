-- calls: only text messages can be tagged 'call'; end_tour_call ends them once with a length (rolled back)
begin;
do $$
declare t uuid; u uuid; m uuid; n integer; secs integer;
begin
  select tour_id, user_id into t, u from public.tour_members limit 1;
  if t is null then raise notice 'call_end: no tour to test with, skipped'; return; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  insert into public.tour_messages (tour_id, author_id, kind, body, tag, created_at)
  values (t, u, 'text', 'e2e1:1:AAAAAAAAAAAAAAAA:' || repeat('A', 40), 'call', now() - interval '135 seconds')
  returning id into m;
  n := public.end_tour_call(t);
  select call_seconds into secs from public.tour_messages where id = m;
  if n < 1 or secs not between 134 and 140 then raise exception 'FAILED: call not ended with its length (%, %)', n, secs; end if;
  n := public.end_tour_call(t);
  if n <> 0 then raise exception 'FAILED: an ended call was ended again'; end if;
  begin
    insert into public.tour_messages (tour_id, author_id, kind, body, tag) values (t, u, 'text', 'x', 'party');
    raise exception 'FAILED: an unknown tag was accepted';
  exception when check_violation then null;
  end;
  raise notice 'call_end: all checks passed';
end $$;
rollback;
