-- End-to-end encrypted tour chats (owner, 7 Dec).
-- The server only stores and passes on locked data; it never sees a message, photo, voice note or
-- file name. The locking happens in the app (src/lib/e2ee.ts, Web Crypto):
--   * every phone or browser makes its own key pair (ECDH P-256). The private half never leaves the
--     device (it cannot even be exported); the public half is saved here (device_keys).
--   * every tour has a secret group key per "version" (AES-GCM 256). It is stored here only locked
--     ("wrapped") for each member's device (tour_keys), so only those devices can open it.
--   * the first member to open the chat claims version 1 and makes the key (claim_tour_key). When
--     someone leaves or is removed, the tour is marked for a new key (trigger below) and the next
--     member online makes version 2, so people who left cannot read new messages.
--   * members' apps share the keys they hold with members' devices that lack them (share_tour_key),
--     so new members and new phones can read the chat.
-- send_tour_message now refuses any message that is not locked ("e2e1:" + version + iv + data), and
-- notifications say only "New message", never the text.
-- Haatmilao AI is the exception, shown in the app: a message that says @haatmilaoai is sent to the AI
-- by the person's app to be answered, and the AI's answers are not encrypted.

alter table public.tours
  add column key_version integer not null default 0 check (key_version >= 0),
  add column key_rotate boolean not null default false;

-- ---------- device public keys ----------
create table public.device_keys (
  id uuid primary key, -- made on the device
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  public_key text not null check (public_key ~ '^[A-Za-z0-9+/]{86}[A-Za-z0-9+/=]{2}$'), -- 65-byte P-256 point
  created_at timestamptz not null default now()
);
create index device_keys_user on public.device_keys (user_id, created_at desc);
alter table public.device_keys enable row level security;

-- people I share a tour with (for reading their public keys)
create function public.shares_tour_with(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() or exists (
    select 1 from public.tour_members a join public.tour_members b on b.tour_id = a.tour_id
    where a.user_id = auth.uid() and b.user_id = p_user);
$$;
revoke execute on function public.shares_tour_with(uuid) from public, anon;
grant execute on function public.shares_tour_with(uuid) to authenticated;

create policy "Device keys of me and my tour mates" on public.device_keys
  for select to authenticated using (public.shares_tour_with(user_id));
grant select on public.device_keys to authenticated;

-- this device's public key; at most 8 devices per person (the oldest are dropped)
create function public.register_device_key(p_id uuid, p_public_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if exists (select 1 from public.device_keys where id = p_id and user_id <> auth.uid()) then
    raise exception 'Device not recognised';
  end if;
  insert into public.device_keys (id, user_id, public_key) values (p_id, auth.uid(), p_public_key)
  on conflict (id) do nothing;
  delete from public.device_keys where user_id = auth.uid() and id in (
    select id from public.device_keys where user_id = auth.uid() order by created_at desc offset 8);
end;
$$;
revoke execute on function public.register_device_key(uuid, text) from public, anon;
grant execute on function public.register_device_key(uuid, text) to authenticated;

-- ---------- locked tour keys ----------
create table public.tour_keys (
  tour_id uuid not null references public.tours (id) on delete cascade,
  version integer not null check (version >= 1),
  device_id uuid not null references public.device_keys (id) on delete cascade,
  wrapped text not null check (wrapped ~ '^[A-Za-z0-9+/=]{40,120}$'), -- iv + locked key
  wrapped_by uuid references public.device_keys (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (tour_id, version, device_id)
);
create index tour_keys_device on public.tour_keys (device_id);
create index tour_keys_wrapped_by on public.tour_keys (wrapped_by);
alter table public.tour_keys enable row level security;
create policy "My devices' locked keys" on public.tour_keys
  for select to authenticated using (
    exists (select 1 from public.device_keys d where d.id = device_id and d.user_id = (select auth.uid())));
grant select on public.tour_keys to authenticated;

-- someone left: the next member online makes a new key
create function public.tour_member_left()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.tours set key_rotate = true where id = old.tour_id and key_version > 0;
  return old;
end;
$$;
create trigger tour_member_left after delete on public.tour_members
  for each row execute function public.tour_member_left();

-- claim the next key version: returns it when this call won (make the key now), null otherwise
create function public.claim_tour_key(p_tour uuid, p_device uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  if not public.is_tour_member(p_tour) then raise exception 'You are not in this tour'; end if;
  if not exists (select 1 from public.device_keys where id = p_device and user_id = auth.uid()) then
    raise exception 'Device not recognised';
  end if;
  update public.tours set key_version = key_version + 1, key_rotate = false
  where id = p_tour and status <> 'cancelled' and (key_version = 0 or key_rotate)
  returning key_version into v;
  return v;
end;
$$;
revoke execute on function public.claim_tour_key(uuid, uuid) from public, anon;
grant execute on function public.claim_tour_key(uuid, uuid) to authenticated;

-- give locked keys to members' devices: rows [{"version", "device_id", "wrapped"}], locked by p_by
create function public.share_tour_key(p_tour uuid, p_by uuid, p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare r jsonb; n integer := 0; v_max integer;
begin
  if not public.is_tour_member(p_tour) then raise exception 'You are not in this tour'; end if;
  if not exists (select 1 from public.device_keys where id = p_by and user_id = auth.uid()) then
    raise exception 'Device not recognised';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 300 then raise exception 'Bad request'; end if;
  select key_version into v_max from public.tours where id = p_tour;
  for r in select * from jsonb_array_elements(p_rows) loop
    -- only to devices of people in the tour, only versions that exist
    if (r->>'version')::integer between 1 and v_max
       and exists (select 1 from public.device_keys d join public.tour_members m on m.user_id = d.user_id
                   where d.id = (r->>'device_id')::uuid and m.tour_id = p_tour) then
      insert into public.tour_keys (tour_id, version, device_id, wrapped, wrapped_by)
      values (p_tour, (r->>'version')::integer, (r->>'device_id')::uuid, r->>'wrapped', p_by)
      on conflict do nothing;
      if found then n := n + 1; end if;
    end if;
  end loop;
  return n;
end;
$$;
revoke execute on function public.share_tour_key(uuid, uuid, jsonb) from public, anon;
grant execute on function public.share_tour_key(uuid, uuid, jsonb) to authenticated;

-- which members' devices still lack which key versions (only versions someone already holds)
create function public.tour_key_missing(p_tour uuid)
returns table (version integer, device_id uuid, public_key text)
language sql stable security definer set search_path = '' as $$
  select v.version, d.id, d.public_key
  from (select distinct k.version from public.tour_keys k where k.tour_id = p_tour) v
  cross join public.device_keys d
  join public.tour_members m on m.user_id = d.user_id and m.tour_id = p_tour
  where public.is_tour_member(p_tour)
    and not exists (select 1 from public.tour_keys k
                    where k.tour_id = p_tour and k.version = v.version and k.device_id = d.id)
  limit 300;
$$;
revoke execute on function public.tour_key_missing(uuid) from public, anon;
grant execute on function public.tour_key_missing(uuid) to authenticated;

-- ---------- messages must be locked ----------
alter table public.tour_messages drop constraint if exists tour_messages_body_check;
alter table public.tour_messages add constraint tour_messages_body_check check (char_length(body) <= 16000);

insert into storage.buckets (id, name, public) values ('tour-files', 'tour-files', false) on conflict (id) do nothing;
update storage.buckets
set allowed_mime_types = array_append(allowed_mime_types, 'application/octet-stream')
where id = 'tour-files' and not ('application/octet-stream' = any (allowed_mime_types));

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
          case when p_tag = 'ticket' then 'ticket' end,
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

-- messages sent before encryption was switched on (if any) are removed, so a chat is all locked
delete from public.tour_messages where kind in ('text', 'image', 'voice', 'file') and body !~ '^e2e1:';
