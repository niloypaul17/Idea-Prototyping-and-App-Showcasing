-- Tour chat like a normal group chat (owner, 22 Dec): no end-to-end keys, no waiting. A new member reads the
-- whole history at once; a removed or leaving member can read nothing (row level security + storage policy
-- already check membership). The server CAN read messages now; the app and Privacy page say so.
-- Also: leave for everyone (the admin hands the group over, or the group ends when nobody is left) and
-- delete for the admin in any state (the old delete only worked while planning).

-- 1. no new keys when someone leaves
drop trigger if exists tour_member_left on public.tour_members;

-- 2. send_tour_message takes plain messages ("p1:" + JSON)
create or replace function public.send_tour_message(
  p_tour uuid, p_kind text, p_body text,
  p_file_path text default null, p_file_name text default null, p_file_size integer default null,
  p_mime text default null, p_tag text default null,
  p_mentions uuid[] default '{}', p_all boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_body text := trim(coalesce(p_body, ''));
  v_tour public.tours;
  v_me text;
  v_mentions uuid[];
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if not public.is_tour_member(p_tour) then raise exception 'You are not in this tour'; end if;
  if public.is_banned(auth.uid()) then raise exception 'Your account is deactivated'; end if;
  select * into v_tour from public.tours where id = p_tour;
  if v_tour.status = 'cancelled' then raise exception 'This tour was cancelled'; end if;
  if p_kind not in ('text', 'image', 'voice', 'file') then raise exception 'Unknown message type'; end if;
  -- plain chat (22 Dec): the message is "p1:" + JSON. Old "e2e1:" locked messages can no longer be sent.
  if v_body !~ '^p1:\{' or char_length(v_body) not between 8 and 16000 then
    raise exception 'Message not recognised. Update the app and try again.';
  end if;
  if p_kind <> 'text' then
    if coalesce(p_file_path, '') !~ ('^' || p_tour::text || '/[0-9a-f-]{36}\.[a-z0-9]{1,5}$') then
      raise exception 'File not recognised';
    end if;
    if p_kind = 'image' and coalesce(p_mime, '') !~ '^image/(jpeg|png|webp|gif)$' then raise exception 'Not a photo'; end if;
    if p_kind = 'voice' and coalesce(p_mime, '') !~ '^audio/' then raise exception 'Not a voice note'; end if;
  end if;
  if (select count(*) from public.tour_messages
      where author_id = auth.uid() and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Slow down a little: 20 messages a minute at most.';
  end if;

  -- only people in this tour can be mentioned
  select coalesce(array_agg(m.user_id), '{}') into v_mentions
  from public.tour_members m where m.tour_id = p_tour and m.user_id = any (coalesce(p_mentions, '{}'))
    and m.user_id <> auth.uid();

  -- the file name is inside the body (p1 JSON); the server keeps the kind of file and its size
  insert into public.tour_messages (tour_id, author_id, kind, body, file_path, file_name, file_size,
                                    mime, tag, mentions, mention_all)
  values (p_tour, auth.uid(), p_kind, v_body,
          case when p_kind = 'text' then null else p_file_path end,
          null,
          case when p_kind = 'text' then null else p_file_size end,
          case when p_kind = 'text' then null else p_mime end,
          case when p_tag = 'ticket' and p_kind <> 'text' then 'ticket'
               when p_tag = 'call' and p_kind = 'text' then 'call' end,
          v_mentions, coalesce(p_all, false))
  returning id into v_id;

  -- notifications never carry the message itself
  select split_part(full_name, ' ', 1) into v_me from public.profiles where id = auth.uid();
  insert into public.notifications (user_id, kind, title, body, link)
  select m.user_id,
         case when p_all then 'everyone' else 'mention' end,
         left(coalesce(v_me, 'Someone') || case when p_all then ' wrote to everyone in ' else ' mentioned you in ' end
              || v_tour.title, 120),
         case p_kind when 'image' then 'Sent a photo' when 'voice' then 'Sent a voice note'
                     when 'file' then 'Sent a file' else 'New message' end,
         '/tours/' || p_tour::text || '?tab=chat'
  from public.tour_members m
  where m.tour_id = p_tour and m.user_id <> auth.uid()
    and (coalesce(p_all, false) or m.user_id = any (v_mentions));
  return v_id;
end;
$$;

-- 3. leave the group (anyone). The admin: the role goes to the oldest moderator, else the oldest member;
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

-- 4. the admin deletes the group in any state (files are removed by the app first)
create function public.delete_tour(p_tour uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.tour_role(p_tour) is distinct from 'owner' then raise exception 'Only the tour admin can delete the tour'; end if;
  delete from public.tours where id = p_tour;
end;
$$;
revoke execute on function public.delete_tour(uuid) from public, anon;
grant execute on function public.delete_tour(uuid) to authenticated;

-- 5. call signalling used to be authenticated by the chat key. Now the call channel is private and the
--    database lets only members of that tour send or receive on it (Realtime Authorization, free).
create policy "Tour members use their call channel" on realtime.messages
  for select to authenticated using (
    extension = 'broadcast'
    and case when realtime.topic() ~ '^tour-call:[0-9a-f-]{36}$'
             then public.is_tour_member(substring(realtime.topic() from 11)::uuid) else false end);
create policy "Tour members send on their call channel" on realtime.messages
  for insert to authenticated with check (
    extension = 'broadcast'
    and case when realtime.topic() ~ '^tour-call:[0-9a-f-]{36}$'
             then public.is_tour_member(substring(realtime.topic() from 11)::uuid) else false end);
