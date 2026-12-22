-- Private chat between two people who shook hands, and chat history that survives a new phone.
-- A private chat is one more kind of group (tours.event_type = 'direct'), so messages, files, calls and keys
-- stay one system. Both people are plain members: nobody can remove the other or delete the other's messages.
-- Only adds things; event chats work as before.

-- ---------- one chat for each pair ----------
alter table public.tours
  add column direct_key text unique,
  add constraint tours_direct_has_key check ((event_type = 'direct') = (direct_key is not null));

alter table public.tour_members
  add column last_read_at timestamptz not null default now(); -- "Seen", and what counts as unread

-- control messages (a reaction, an edit, a vote, a game move) are locked like all others; this only says
-- "do not count or announce it", never what it is
alter table public.tour_messages add column silent boolean not null default false;

-- mute and archive are my own business: only functions read this
create table public.chat_prefs (
  user_id uuid not null references public.profiles (id) on delete cascade,
  tour_id uuid not null references public.tours (id) on delete cascade,
  muted boolean not null default false,
  archived_at timestamptz,
  primary key (user_id, tour_id)
);
create index chat_prefs_tour on public.chat_prefs (tour_id);
alter table public.chat_prefs enable row level security;

-- "Delete for me"
create table public.hidden_messages (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  message_id uuid not null references public.tour_messages (id) on delete cascade,
  primary key (user_id, message_id)
);
create index hidden_messages_message on public.hidden_messages (message_id);
alter table public.hidden_messages enable row level security;
create policy "I see what I hid" on public.hidden_messages
  for select to authenticated using (user_id = (select auth.uid()));
create policy "I hide a message I can read" on public.hidden_messages
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (select 1 from public.tour_messages m where m.id = message_id));
grant select, insert on public.hidden_messages to authenticated;

-- may people write here? Events: yes. A private chat: only while the handshake stands and nobody blocked anybody
create function public.chat_open(p_tour uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select t.event_type <> 'direct' or exists (
      select 1 from public.tour_members a join public.tour_members b on b.tour_id = a.tour_id and a.user_id < b.user_id
      where a.tour_id = t.id and public.is_handshaken(a.user_id, b.user_id) and not public.is_blocked_pair(a.user_id, b.user_id))
    from public.tours t where t.id = p_tour), false);
$$;
revoke execute on function public.chat_open(uuid) from public, anon, authenticated;

create function public.open_direct(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v_id uuid; v_key text := least(auth.uid(), p_other)::text || ':' || greatest(auth.uid(), p_other)::text;
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if p_other is null or p_other = me then raise exception 'Person not found'; end if;
  select id into v_id from public.tours where direct_key = v_key;
  if v_id is not null then return v_id; end if; -- old messages stay readable, whatever happened since
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  if not public.is_handshaken(me, p_other) or public.is_blocked_pair(me, p_other) then
    raise exception 'You can write only to people you shook hands with';
  end if;
  insert into public.tours (event_type, direct_key, title, invite_code)
  values ('direct', v_key, 'Private chat', upper(replace(gen_random_uuid()::text, '-', '')))
  on conflict (direct_key) do nothing returning id into v_id;
  if v_id is null then return (select id from public.tours where direct_key = v_key); end if; -- both tapped at once
  insert into public.tour_members (tour_id, user_id) values (v_id, me), (v_id, p_other);
  return v_id;
end;
$$;

-- nobody leaves a private chat (it would lock the other person out of new keys); archive and mute do that job
drop policy "Members can leave" on public.tour_members;
create policy "Members can leave" on public.tour_members
  for delete to authenticated using (
    user_id = (select auth.uid()) and role = 'member'
    and exists (select 1 from public.tours t where t.id = tour_id and t.event_type <> 'direct'));
do $$
declare d text := pg_get_functiondef('public.leave_tour(uuid)'::regprocedure);
  v_from text := 'if v_mine is null then raise exception ''You are not in this tour''; end if;';
begin
  if position(v_from in d) = 0 then raise exception 'leave_tour changed, check this migration'; end if;
  execute replace(d, v_from, v_from || chr(10) ||
    '  if exists (select 1 from public.tours where id = p_tour and event_type = ''direct'') then raise exception ''Archive this chat instead''; end if;');
end;
$$;

-- Haatmilao AI never writes in a private chat
create function public.no_ai_in_private_chats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.tours where id = new.tour_id and event_type = 'direct') then
    raise exception 'Haatmilao AI is not in private chats';
  end if;
  return new;
end;
$$;
create trigger no_ai_in_private_chats before insert on public.tour_messages
  for each row when (new.kind = 'ai') execute function public.no_ai_in_private_chats();

-- ---------- files: only where I may write ----------
create function public.tour_folder_writer(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.tour_folder_member(p_name) and public.chat_open(((storage.foldername(p_name))[1])::uuid);
$$;
revoke execute on function public.tour_folder_writer(text) from public, anon;
grant execute on function public.tour_folder_writer(text) to authenticated;
drop policy "Tour members upload chat files" on storage.objects;
create policy "Tour members upload chat files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tour-files' and public.tour_folder_writer(name)
              and storage.filename(name) ~ '^[0-9a-f-]{36}\.[a-z0-9]{1,5}$'
              and not public.i_am_banned());

-- ---------- sending ----------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('mention', 'everyone', 'tour', 'admin', 'enquiry', 'feed_comment', 'people', 'like', 'share', 'message'));
-- swipe to delete
create policy "I delete my notifications" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));
grant delete on public.notifications to authenticated;

-- the same as before, plus: p_silent, private chats, muted people are not told
drop function public.send_tour_message(uuid, text, text, text, text, integer, text, text, uuid[], boolean);
create function public.send_tour_message(
  p_tour uuid, p_kind text, p_body text,
  p_file_path text default null, p_file_name text default null, p_file_size integer default null,
  p_mime text default null, p_tag text default null,
  p_mentions uuid[] default '{}', p_all boolean default false, p_silent boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_body text := trim(coalesce(p_body, ''));
  v_silent boolean := coalesce(p_silent, false);
  v_tour public.tours;
  v_me text;
  v_mentions uuid[];
  v_link text := '/messages/' || p_tour::text;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if not public.is_tour_member(p_tour) then raise exception 'You are not in this tour'; end if;
  if public.is_banned(auth.uid()) then raise exception 'Your account is deactivated'; end if;
  select * into v_tour from public.tours where id = p_tour;
  if v_tour.status = 'cancelled' then raise exception 'This tour was cancelled'; end if;
  if not public.chat_open(p_tour) then raise exception 'You can write only to people you shook hands with'; end if;
  if p_kind not in ('text', 'image', 'voice', 'file') or (v_silent and p_kind <> 'text') then raise exception 'Unknown message type'; end if;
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
  -- reactions and game moves are quick, so they have their own, higher limit
  if (select count(*) from public.tour_messages
      where author_id = auth.uid() and silent = v_silent and created_at > now() - interval '1 minute')
     >= (case when v_silent then 60 else 20 end) then
    raise exception 'Slow down a little: 20 messages a minute at most.';
  end if;

  -- only people in this tour can be mentioned
  select coalesce(array_agg(m.user_id), '{}') into v_mentions
  from public.tour_members m where m.tour_id = p_tour and m.user_id = any (coalesce(p_mentions, '{}'))
    and m.user_id <> auth.uid();

  -- the file name is inside the locked body; the server keeps only the kind of file and its size
  insert into public.tour_messages (tour_id, author_id, kind, body, file_path, file_name, file_size,
                                    mime, tag, mentions, mention_all, silent)
  values (p_tour, auth.uid(), p_kind, v_body,
          case when p_kind = 'text' then null else p_file_path end,
          null,
          case when p_kind = 'text' then null else p_file_size end,
          case when p_kind = 'text' then null else p_mime end,
          case when p_tag = 'ticket' and p_kind <> 'text' then 'ticket'
               when p_tag = 'call' and p_kind = 'text' and not v_silent then 'call' end,
          v_mentions, coalesce(p_all, false), v_silent)
  returning id into v_id;
  if v_silent then return v_id; end if;

  -- notifications never carry the message itself
  if v_tour.event_type = 'direct' then
    -- one line for each chat, so a long talk is not fifty notifications
    delete from public.notifications n using public.tour_members m
    where m.tour_id = p_tour and m.user_id <> auth.uid() and n.user_id = m.user_id and n.kind = 'message' and n.link = v_link;
    insert into public.notifications (user_id, kind, title, body, link)
    select m.user_id, 'message', left((select full_name from public.profiles where id = auth.uid()), 120),
           case when p_tag = 'call' then 'Is calling you' else 'New message' end, v_link
    from public.tour_members m
    where m.tour_id = p_tour and m.user_id <> auth.uid()
      and not exists (select 1 from public.chat_prefs c where c.user_id = m.user_id and c.tour_id = p_tour and c.muted);
    return v_id;
  end if;
  select split_part(full_name, ' ', 1) into v_me from public.profiles where id = auth.uid();
  insert into public.notifications (user_id, kind, title, body, link)
  select m.user_id,
         case when p_all then 'everyone' else 'mention' end,
         left(coalesce(v_me, 'Someone') || case when p_all then ' wrote to everyone in ' else ' mentioned you in ' end
              || v_tour.title, 120),
         case p_kind when 'image' then 'Sent a photo' when 'voice' then 'Sent a voice note'
                     when 'file' then 'Sent a file' else 'New message' end,
         '/events/' || p_tour::text || '?tab=chat'
  from public.tour_members m
  where m.tour_id = p_tour and m.user_id <> auth.uid()
    and (coalesce(p_all, false) or m.user_id = any (v_mentions))
    and not exists (select 1 from public.chat_prefs c where c.user_id = m.user_id and c.tour_id = p_tour and c.muted);
  return v_id;
end;
$$;

-- ---------- the Messages page ----------
create function public.my_chats(p_tour uuid default null)
returns table (id uuid, event_type text, title text, other_id uuid, other_name text, other_avatar text,
               last_at timestamptz, last_kind text, last_tag text, last_mine boolean, unread integer,
               muted boolean, archived boolean, can_write boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.event_type, t.title, o.id, o.full_name, o.avatar,
         coalesce(l.created_at, t.created_at), l.kind, l.tag, l.author_id = auth.uid(),
         (select count(*)::integer from (
            select 1 from public.tour_messages x
            where x.tour_id = t.id and x.created_at > m.last_read_at and not x.silent and x.author_id is distinct from auth.uid()
            limit 100) q),
         coalesce(c.muted, false),
         coalesce(c.archived_at >= coalesce(l.created_at, t.created_at), false), -- a new message brings it back
         t.status <> 'cancelled' and public.chat_open(t.id)
  from public.tour_members m
  join public.tours t on t.id = m.tour_id
  left join public.chat_prefs c on c.tour_id = t.id and c.user_id = m.user_id
  left join lateral (
    select p.id, p.full_name, p.avatar from public.tour_members om join public.profiles p on p.id = om.user_id
    where t.event_type = 'direct' and om.tour_id = t.id and om.user_id <> auth.uid() limit 1) o on true
  left join lateral (
    select x.kind, x.tag, x.author_id, x.created_at from public.tour_messages x
    where x.tour_id = t.id and not x.silent order by x.created_at desc limit 1) l on true
  where m.user_id = auth.uid() and (p_tour is null or t.id = p_tour)
  order by 7 desc limit 200;
$$;

create function public.unread_chats()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.tour_members m
  where m.user_id = auth.uid()
    and not exists (select 1 from public.chat_prefs c where c.user_id = m.user_id and c.tour_id = m.tour_id and c.muted)
    and exists (select 1 from public.tour_messages x
                where x.tour_id = m.tour_id and x.created_at > m.last_read_at and not x.silent and x.author_id is distinct from auth.uid());
$$;

create function public.mark_chat_read(p_tour uuid)
returns void language sql security definer set search_path = '' as $$
  update public.tour_members set last_read_at = now() where tour_id = p_tour and user_id = auth.uid();
  delete from public.notifications where user_id = auth.uid() and kind = 'message' and link = '/messages/' || p_tour::text;
$$;

-- null keeps what it was
create function public.set_chat_prefs(p_tour uuid, p_muted boolean default null, p_archived boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_tour_member(p_tour) then raise exception 'You are not in this chat'; end if;
  insert into public.chat_prefs as c (user_id, tour_id, muted, archived_at)
  values (auth.uid(), p_tour, coalesce(p_muted, false), case when p_archived then now() end)
  on conflict (user_id, tour_id) do update set
    muted = coalesce(p_muted, c.muted),
    archived_at = case when p_archived is null then c.archived_at when p_archived then now() end;
end;
$$;

-- ---------- recovery code: chat history on a new phone ----------
-- The phone makes one more key pair, the backup, and locks its private half with a random 24-character code
-- that only the person sees. The server keeps the locked half. The backup counts as one more device of that
-- person, so members' phones lock every chat key for it by themselves (tour_key_missing, share_tour_key).
alter table public.device_keys add column is_backup boolean not null default false;
create table public.key_backups (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  device_id uuid not null references public.device_keys (id) on delete cascade,
  salt text not null check (salt ~ '^[A-Za-z0-9+/=]{20,48}$'),
  locked text not null check (locked ~ '^[A-Za-z0-9+/=]+$' and char_length(locked) between 100 and 600),
  created_at timestamptz not null default now()
);
create index key_backups_device on public.key_backups (device_id);
alter table public.key_backups enable row level security;
create policy "My locked backup" on public.key_backups
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.key_backups to authenticated;

-- a new code replaces the old one, which opens nothing afterwards
create function public.save_key_backup(p_id uuid, p_public_key text, p_salt text, p_locked text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  delete from public.device_keys where user_id = auth.uid() and is_backup; -- its backup and keys go with it
  insert into public.device_keys (id, user_id, public_key, is_backup) values (p_id, auth.uid(), p_public_key, true);
  insert into public.key_backups (user_id, device_id, salt, locked) values (auth.uid(), p_id, p_salt, p_locked);
end;
$$;

-- at most 8 devices; the backup is not one of them
create or replace function public.register_device_key(p_id uuid, p_public_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if exists (select 1 from public.device_keys where id = p_id and user_id <> auth.uid()) then
    raise exception 'Device not recognised';
  end if;
  insert into public.device_keys (id, user_id, public_key) values (p_id, auth.uid(), p_public_key)
  on conflict (id) do nothing;
  delete from public.device_keys where user_id = auth.uid() and id in (
    select id from public.device_keys where user_id = auth.uid() and not is_backup order by created_at desc offset 8);
end;
$$;

-- a locked key opens only with its sender's public key, so keep that beside it: before, the key was lost for
-- good when the sender changed phones. Rows that already lost it count as missing, so members' phones share them again.
alter table public.tour_keys add column sender_key text;
update public.tour_keys k set sender_key = d.public_key from public.device_keys d where d.id = k.wrapped_by;
do $$
declare d text := pg_get_functiondef('public.share_tour_key(uuid,uuid,jsonb)'::regprocedure);
begin
  if position('version, device_id, wrapped, wrapped_by)' in d) = 0 or position('r->>''wrapped'', p_by)' in d) = 0
     or position('on conflict do nothing' in d) = 0 then
    raise exception 'share_tour_key changed, check this migration';
  end if;
  d := replace(d, 'version, device_id, wrapped, wrapped_by)', 'version, device_id, wrapped, wrapped_by, sender_key)');
  d := replace(d, 'r->>''wrapped'', p_by)', 'r->>''wrapped'', p_by, (select public_key from public.device_keys where id = p_by))');
  execute replace(d, 'on conflict do nothing', 'on conflict (tour_id, version, device_id) do update
        set wrapped = excluded.wrapped, wrapped_by = excluded.wrapped_by, sender_key = excluded.sender_key
        where public.tour_keys.sender_key is null');
  d := pg_get_functiondef('public.tour_key_missing(uuid)'::regprocedure);
  if position('and k.device_id = d.id)' in d) = 0 then raise exception 'tour_key_missing changed, check this migration'; end if;
  execute replace(d, 'and k.device_id = d.id)', 'and k.device_id = d.id and k.sender_key is not null)');
end;
$$;

revoke execute on function public.open_direct(uuid), public.my_chats(uuid), public.unread_chats(), public.mark_chat_read(uuid),
  public.set_chat_prefs(uuid, boolean, boolean), public.save_key_backup(uuid, text, text, text), public.no_ai_in_private_chats(),
  public.send_tour_message(uuid, text, text, text, text, integer, text, text, uuid[], boolean, boolean) from public, anon;
revoke execute on function public.no_ai_in_private_chats() from authenticated;
grant execute on function public.open_direct(uuid), public.my_chats(uuid), public.unread_chats(), public.mark_chat_read(uuid),
  public.set_chat_prefs(uuid, boolean, boolean), public.save_key_backup(uuid, text, text, text),
  public.send_tour_message(uuid, text, text, text, text, integer, text, text, uuid[], boolean, boolean) to authenticated;
