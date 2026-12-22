-- Leave for everyone and delete in any state (owner, 22 Dec). The chat stays end-to-end encrypted.
-- Leave: anyone. The admin's role goes to the oldest moderator, else the oldest member; when nobody else is
-- in the group it is deleted (the app removes the files first). The existing trigger makes a new chat key.
-- Delete: the admin, in any state (the old delete only worked while planning).

-- 1. leave the group (anyone). The admin: the role goes to the oldest moderator, else the oldest member;
--    when nobody else is in the group it is deleted (the app removes the files first).
create function public.leave_tour(p_tour uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_mine text := public.tour_role(p_tour); v_next uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if v_mine is null then raise exception 'You are not in this tour'; end if;
  if v_mine <> 'owner' then
    delete from public.tour_members where tour_id = p_tour and user_id = auth.uid();
    return 'left';
  end if;
  select user_id into v_next from public.tour_members
  where tour_id = p_tour and user_id <> auth.uid()
  order by (role = 'moderator') desc, joined_at asc limit 1;
  if v_next is null then
    delete from public.tours where id = p_tour;
    return 'deleted';
  end if;
  update public.tour_members set role = 'owner' where tour_id = p_tour and user_id = v_next;
  update public.tours set created_by = v_next where id = p_tour;
  delete from public.tour_members where tour_id = p_tour and user_id = auth.uid();
  insert into public.notifications (user_id, kind, title, body, link)
  select v_next, 'tour', left('You are now the admin of ' || t.title, 120), 'The last admin left, so the group is yours now.',
         '/tours/' || p_tour::text
  from public.tours t where t.id = p_tour;
  return 'left';
end;
$$;
revoke execute on function public.leave_tour(uuid) from public, anon;
grant execute on function public.leave_tour(uuid) to authenticated;

-- 2. the admin deletes the group in any state (files are removed by the app first)
create function public.delete_tour(p_tour uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.tour_role(p_tour) is distinct from 'owner' then raise exception 'Only the tour admin can delete the tour'; end if;
  delete from public.tours where id = p_tour;
end;
$$;
revoke execute on function public.delete_tour(uuid) from public, anon;
grant execute on function public.delete_tour(uuid) to authenticated;

