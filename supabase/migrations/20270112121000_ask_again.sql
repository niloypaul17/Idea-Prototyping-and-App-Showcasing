-- Taking a join request back removed the admin's notification, and asking again within the hour did not bring it back: the
-- admin never heard of it. The notification now stays (its buttons only show while somebody is asking), and a later one
-- takes its place.
create or replace function public.enter_event(p_tour uuid, p_ask boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v public.tours; q public.tour_join_requests;
begin
  if me is null then raise exception 'Please sign in'; end if;
  if public.is_banned(me) then raise exception 'Your account is paused'; end if;
  select * into v from public.tours where id = p_tour for update; -- two people cannot take the last place at once
  if exists (select 1 from public.tour_members where tour_id = v.id and user_id = me) then return 'joined'; end if;
  if v.status <> 'planning' or v.end_date < (now() at time zone 'Asia/Dhaka')::date then raise exception 'This event is over'; end if;
  if (select count(*) from public.tour_members where tour_id = v.id) >= 30 then raise exception 'This event is full (30 people)'; end if;
  select * into q from public.tour_join_requests where tour_id = v.id and user_id = me;
  if q.declines >= 3 then raise exception 'The admin said no three times. You cannot ask again.'; end if;
  if q.declined_at > now() - interval '24 hours' then raise exception 'The admin said no. You can ask again after 24 hours.'; end if;
  if not p_ask then
    delete from public.tour_join_requests where tour_id = v.id and user_id = me;
    insert into public.tour_members (tour_id, user_id) values (v.id, me);
    return 'joined';
  end if;
  if q.status = 'asked' then return 'asked'; end if;
  if (select count(*) from public.tour_join_requests where user_id = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Slow down a little';
  end if;
  insert into public.tour_join_requests (tour_id, user_id) values (v.id, me)
  on conflict (tour_id, user_id) do update set status = 'asked', created_at = now();
  if q.created_at is null or q.created_at < now() - interval '1 hour' then -- asking and taking it back does not ring again: the admin still has the first one
    delete from public.notifications where kind = 'tour' and title = 'Join request' and actor_id = me and link = '/tours/' || v.id;
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    select m.user_id, 'tour', 'Join request', left((select full_name from public.profiles where id = me) || ' wants to join ' || v.title || '.', 200), '/tours/' || v.id, me
    from public.tour_members m where m.tour_id = v.id and m.role in ('owner', 'moderator');
  end if;
  return 'asked';
end $$;

create or replace function public.withdraw_join(p_tour uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.tour_join_requests set status = 'withdrawn' where tour_id = p_tour and user_id = auth.uid() and status = 'asked';
end $$;
