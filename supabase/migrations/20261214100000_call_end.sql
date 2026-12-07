-- Tour calls end when nobody is left. A call starts with a locked chat message tagged 'call'.
-- When the last person leaves (or nobody joined), the app calls end_tour_call: the message gets
-- call_ended_at and call_seconds (worked out here, from when the call message was sent), and
-- the chat then shows "Video call, 2 min 14 s" with no Join button, so nobody can join it again.

alter table public.tour_messages drop constraint if exists tour_messages_tag_check;
alter table public.tour_messages
  add constraint tour_messages_tag_check check (tag in ('ticket', 'call')),
  add column call_ended_at timestamptz,
  add column call_seconds integer check (call_seconds between 0 and 86400);

-- the same as before, and a text message may now be tagged 'call'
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
  -- end-to-end: only locked messages, made with a key version the tour has
  if v_body !~ '^e2e1:[0-9]{1,4}:[A-Za-z0-9+/=]{16}:[A-Za-z0-9+/=]+$' or char_length(v_body) not between 48 and 16000 then
    raise exception 'Messages must be encrypted. Update the app and try again.';
  end if;
  if split_part(v_body, ':', 2)::integer not between 1 and v_tour.key_version then
    raise exception 'Unknown key. Reopen the chat and try again.';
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

  -- the file name is inside the locked body; the server keeps only the kind of file and its size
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
revoke execute on function public.send_tour_message(uuid, text, text, text, text, integer, text, text, uuid[], boolean) from public, anon;
grant execute on function public.send_tour_message(uuid, text, text, text, text, integer, text, text, uuid[], boolean) to authenticated;

-- end the tour's open calls. p_known = false when the app found the call already empty
-- (for example the last phone lost power), so the length is not known and is left out.
create function public.end_tour_call(p_tour uuid, p_known boolean default true)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not public.is_tour_member(p_tour) then raise exception 'Tour not found'; end if;
  update public.tour_messages
     set call_ended_at = now(),
         call_seconds = case when p_known
                             then least(86400, greatest(0, extract(epoch from now() - created_at)::integer)) end
   where tour_id = p_tour and tag = 'call' and call_ended_at is null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.end_tour_call(uuid, boolean) from public, anon;
grant execute on function public.end_tour_call(uuid, boolean) to authenticated;
