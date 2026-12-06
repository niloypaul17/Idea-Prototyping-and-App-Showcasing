-- Tour group chat, roles, map and notifications.
-- Roles: the planner is the tour's Admin (role 'owner'), who can make anyone a Moderator, remove anyone,
-- clear the chat and cancel the tour. Moderators can remove members. Everyone in the tour chats,
-- shares photos, voice notes and files, mentions people (@name, @everyone, @haatmilaoai) and checks in
-- on the map. Files sit in the private "tour-files" bucket; clearing the chat or deleting the tour
-- removes them (the app deletes them through the Storage API first).

-- ---------- roles, status, destination ----------
alter table public.tour_members drop constraint if exists tour_members_role_check;
alter table public.tour_members add constraint tour_members_role_check
  check (role in ('owner', 'moderator', 'member'));

alter table public.tours drop constraint if exists tours_status_check;
alter table public.tours add constraint tours_status_check check (status in ('planning', 'done', 'cancelled'));
alter table public.tours
  add column dest_lat double precision check (dest_lat between 20 and 27),
  add column dest_lng double precision check (dest_lng between 88 and 93),
  add column cancelled_at timestamptz;

create function public.tour_role(p_tour uuid)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.tour_members where tour_id = p_tour and user_id = auth.uid();
$$;
revoke execute on function public.tour_role(uuid) from public, anon;
grant execute on function public.tour_role(uuid) to authenticated;

-- ---------- messages ----------
create table public.tour_messages (
  id uuid primary key default gen_random_uuid(),
  tour_id uuid not null references public.tours (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null, -- null = Haatmilao AI
  kind text not null check (kind in ('text', 'image', 'voice', 'file', 'ai', 'system')),
  body text not null default '' check (char_length(body) <= 2000),
  file_path text,
  file_name text check (char_length(file_name) <= 120),
  file_size integer check (file_size between 1 and 10485760),
  mime text check (char_length(mime) <= 100),
  tag text check (tag in ('ticket')),
  mentions uuid[] not null default '{}',
  mention_all boolean not null default false,
  created_at timestamptz not null default now()
);
create index tour_messages_tour on public.tour_messages (tour_id, created_at desc);
create index tour_messages_files on public.tour_messages (tour_id, created_at desc) where file_path is not null;
alter table public.tour_messages enable row level security;
create policy "Tour members read the chat" on public.tour_messages
  for select to authenticated using (public.is_tour_member(tour_id));
grant select on public.tour_messages to authenticated;
alter publication supabase_realtime add table public.tour_messages;

-- ---------- map: checkpoints and check-ins ----------
create table public.tour_checkpoints (
  id uuid primary key default gen_random_uuid(),
  tour_id uuid not null references public.tours (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  lat double precision not null check (lat between 20 and 27),
  lng double precision not null check (lng between 88 and 93),
  position integer not null default 0,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index tour_checkpoints_tour on public.tour_checkpoints (tour_id, position);
alter table public.tour_checkpoints enable row level security;
create policy "Tour members see checkpoints" on public.tour_checkpoints
  for select to authenticated using (public.is_tour_member(tour_id));
grant select on public.tour_checkpoints to authenticated;

create table public.tour_checkins (
  id uuid primary key default gen_random_uuid(),
  tour_id uuid not null references public.tours (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  checkpoint_id uuid references public.tour_checkpoints (id) on delete set null,
  lat double precision not null check (lat between 20 and 27),
  lng double precision not null check (lng between 88 and 93),
  created_at timestamptz not null default now()
);
create index tour_checkins_tour on public.tour_checkins (tour_id, created_at);
alter table public.tour_checkins enable row level security;
create policy "Tour members see check-ins" on public.tour_checkins
  for select to authenticated using (public.is_tour_member(tour_id));
grant select on public.tour_checkins to authenticated;

-- ---------- notifications (in-app list; the push Edge Function also sends them to phones) ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('mention', 'everyone', 'tour', 'admin')),
  title text not null check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 200),
  link text not null default '/' check (link ~ '^/[A-Za-z0-9/_?=&#-]*$'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "I read my notifications" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.notifications to authenticated;
alter publication supabase_realtime add table public.notifications;

create function public.mark_notifications_read()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null;
$$;
revoke execute on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

create table public.push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 600),
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "I see my devices" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "I add my device" on public.push_subscriptions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "I remove my device" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on public.push_subscriptions to authenticated;

-- ---------- functions ----------
-- Send a message. Files must already be uploaded to tour-files/<tour id>/...
create function public.send_tour_message(
  p_tour uuid, p_kind text, p_body text,
  p_file_path text default null, p_file_name text default null, p_file_size integer default null,
  p_mime text default null, p_tag text default null,
  p_mentions uuid[] default '{}', p_all boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_body text := left(trim(coalesce(p_body, '')), 2000);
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
  if p_kind = 'text' and v_body = '' then raise exception 'Write a message first'; end if;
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

  insert into public.tour_messages (tour_id, author_id, kind, body, file_path, file_name, file_size,
                                    mime, tag, mentions, mention_all)
  values (p_tour, auth.uid(), p_kind, v_body,
          case when p_kind = 'text' then null else p_file_path end,
          case when p_kind = 'text' then null else left(regexp_replace(coalesce(p_file_name, 'file'), '[<>"/\\]', '', 'g'), 120) end,
          case when p_kind = 'text' then null else p_file_size end,
          case when p_kind = 'text' then null else p_mime end,
          case when p_tag = 'ticket' then 'ticket' end,
          v_mentions, coalesce(p_all, false))
  returning id into v_id;

  select split_part(full_name, ' ', 1) into v_me from public.profiles where id = auth.uid();
  insert into public.notifications (user_id, kind, title, body, link)
  select m.user_id,
         case when p_all then 'everyone' else 'mention' end,
         left(coalesce(v_me, 'Someone') || case when p_all then ' wrote to everyone in ' else ' mentioned you in ' end
              || v_tour.title, 120),
         left(case when v_body = '' then 'Sent a file' else v_body end, 200),
         '/tours/' || p_tour::text || '?tab=chat'
  from public.tour_members m
  where m.tour_id = p_tour and m.user_id <> auth.uid()
    and (coalesce(p_all, false) or m.user_id = any (v_mentions));
  return v_id;
end;
$$;
revoke execute on function public.send_tour_message(uuid, text, text, text, text, integer, text, text, uuid[], boolean) from public, anon;
grant execute on function public.send_tour_message(uuid, text, text, text, text, integer, text, text, uuid[], boolean) to authenticated;

-- the AI's reply in the chat (called by the ai-assistant Edge Function only)
create function public.post_ai_tour_message(p_tour uuid, p_body text)
returns uuid language sql security definer set search_path = '' as $$
  insert into public.tour_messages (tour_id, author_id, kind, body)
  values (p_tour, null, 'ai', left(trim(coalesce(p_body, '')), 2000))
  returning id;
$$;
revoke execute on function public.post_ai_tour_message(uuid, text) from public, anon, authenticated;
grant execute on function public.post_ai_tour_message(uuid, text) to service_role;

-- delete one message: its author, a moderator or the admin
create function public.delete_tour_message(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.tour_messages;
begin
  select * into v from public.tour_messages where id = p_id;
  if v.id is null then raise exception 'Message not found'; end if;
  if not (v.author_id = auth.uid() or public.tour_role(v.tour_id) in ('owner', 'moderator')) then
    raise exception 'You can delete only your own messages';
  end if;
  delete from public.tour_messages where id = p_id;
  return v.file_path; -- the app removes the file from storage
end;
$$;
revoke execute on function public.delete_tour_message(uuid) from public, anon;
grant execute on function public.delete_tour_message(uuid) to authenticated;

-- the admin clears the whole chat (files are removed by the app first)
create function public.clear_tour_chat(p_tour uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.tour_role(p_tour) is distinct from 'owner' then raise exception 'Only the tour admin can delete the chat'; end if;
  delete from public.tour_messages where tour_id = p_tour;
end;
$$;
revoke execute on function public.clear_tour_chat(uuid) from public, anon;
grant execute on function public.clear_tour_chat(uuid) to authenticated;

create function public.set_tour_role(p_tour uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.tour_role(p_tour) is distinct from 'owner' then raise exception 'Only the tour admin can change roles'; end if;
  if p_role not in ('moderator', 'member') then raise exception 'Unknown role'; end if;
  if p_user = auth.uid() then raise exception 'You are the admin'; end if;
  update public.tour_members set role = p_role where tour_id = p_tour and user_id = p_user and role <> 'owner';
  if not found then raise exception 'This person is not in the tour'; end if;
end;
$$;
revoke execute on function public.set_tour_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_tour_role(uuid, uuid, text) to authenticated;

-- remove someone: the admin removes anyone; a moderator removes members only
create function public.remove_tour_member(p_tour uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_mine text := public.tour_role(p_tour); v_theirs text;
begin
  select role into v_theirs from public.tour_members where tour_id = p_tour and user_id = p_user;
  if v_theirs is null then raise exception 'This person is not in the tour'; end if;
  if p_user = auth.uid() then raise exception 'Use Leave tour instead'; end if;
  if not (v_mine = 'owner' or (v_mine = 'moderator' and v_theirs = 'member')) then
    raise exception 'You can''t remove this person';
  end if;
  delete from public.tour_members where tour_id = p_tour and user_id = p_user;
end;
$$;
revoke execute on function public.remove_tour_member(uuid, uuid) from public, anon;
grant execute on function public.remove_tour_member(uuid, uuid) to authenticated;

create function public.cancel_tour(p_tour uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.tour_role(p_tour) is distinct from 'owner' then raise exception 'Only the tour admin can cancel the tour'; end if;
  update public.tours set status = 'cancelled', cancelled_at = now() where id = p_tour and status = 'planning';
  if not found then raise exception 'Only a tour that is still being planned can be cancelled'; end if;
  insert into public.notifications (user_id, kind, title, body, link)
  select m.user_id, 'tour', left('Tour cancelled: ' || t.title, 120), 'The tour admin cancelled this tour.',
         '/tours/' || p_tour::text
  from public.tour_members m join public.tours t on t.id = m.tour_id
  where m.tour_id = p_tour and m.user_id <> auth.uid();
end;
$$;
revoke execute on function public.cancel_tour(uuid) from public, anon;
grant execute on function public.cancel_tour(uuid) to authenticated;

-- the destination, from the places list or a searched place
create function public.set_tour_destination(p_tour uuid, p_name text, p_lat double precision, p_lng double precision)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.tour_role(p_tour) not in ('owner', 'moderator') then raise exception 'Only the admin or a moderator can change this'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'Pick a place'; end if;
  if p_lat not between 20 and 27 or p_lng not between 88 and 93 then raise exception 'Pick a place in Bangladesh'; end if;
  update public.tours set destination = trim(p_name), dest_lat = p_lat, dest_lng = p_lng where id = p_tour;
end;
$$;
revoke execute on function public.set_tour_destination(uuid, text, double precision, double precision) from public, anon;
grant execute on function public.set_tour_destination(uuid, text, double precision, double precision) to authenticated;

create function public.add_tour_checkpoint(p_tour uuid, p_name text, p_lat double precision, p_lng double precision)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if public.tour_role(p_tour) not in ('owner', 'moderator') then raise exception 'Only the admin or a moderator can add checkpoints'; end if;
  if (select count(*) from public.tour_checkpoints where tour_id = p_tour) >= 30 then raise exception 'Up to 30 checkpoints'; end if;
  insert into public.tour_checkpoints (tour_id, name, lat, lng, position)
  values (p_tour, left(trim(p_name), 80), p_lat, p_lng,
          coalesce((select max(position) + 1 from public.tour_checkpoints where tour_id = p_tour), 0))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.add_tour_checkpoint(uuid, text, double precision, double precision) from public, anon;
grant execute on function public.add_tour_checkpoint(uuid, text, double precision, double precision) to authenticated;

create function public.remove_tour_checkpoint(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_tour uuid;
begin
  select tour_id into v_tour from public.tour_checkpoints where id = p_id;
  if public.tour_role(v_tour) not in ('owner', 'moderator') then raise exception 'Only the admin or a moderator can remove checkpoints'; end if;
  delete from public.tour_checkpoints where id = p_id;
end;
$$;
revoke execute on function public.remove_tour_checkpoint(uuid) from public, anon;
grant execute on function public.remove_tour_checkpoint(uuid) to authenticated;

-- "We're here": my position now, linked to the nearest checkpoint within 2 km
create function public.tour_checkin(p_tour uuid, p_lat double precision, p_lng double precision)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_cp uuid;
begin
  if not public.is_tour_member(p_tour) then raise exception 'You are not in this tour'; end if;
  if p_lat not between 20 and 27 or p_lng not between 88 and 93 then raise exception 'Check-ins work inside Bangladesh'; end if;
  if exists (select 1 from public.tour_checkins where tour_id = p_tour and user_id = auth.uid()
             and created_at > now() - interval '2 minutes') then
    raise exception 'You checked in a moment ago';
  end if;
  select c.id into v_cp from public.tour_checkpoints c
  where c.tour_id = p_tour
    and 111.0 * sqrt(power(c.lat - p_lat, 2) + power((c.lng - p_lng) * cos(radians(p_lat)), 2)) < 2
  order by power(c.lat - p_lat, 2) + power(c.lng - p_lng, 2) limit 1;
  insert into public.tour_checkins (tour_id, user_id, checkpoint_id, lat, lng)
  values (p_tour, auth.uid(), v_cp, p_lat, p_lng) returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.tour_checkin(uuid, double precision, double precision) from public, anon;
grant execute on function public.tour_checkin(uuid, double precision, double precision) to authenticated;

-- ---------- files: tour-files/<tour id>/<uuid>.<ext>, 10 MB, photos, voice, documents ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tour-files', 'tour-files', false, 10485760, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-m4a',
  'application/pdf', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do nothing;

create function public.tour_folder_member(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (storage.foldername(p_name))[1] ~ '^[0-9a-f-]{36}$'
     and public.is_tour_member(((storage.foldername(p_name))[1])::uuid);
$$;
revoke execute on function public.tour_folder_member(text) from public, anon;
grant execute on function public.tour_folder_member(text) to authenticated;

create policy "Tour members upload chat files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tour-files' and public.tour_folder_member(name)
              and storage.filename(name) ~ '^[0-9a-f-]{36}\.[a-z0-9]{1,5}$'
              and not public.is_banned((select auth.uid())));
create policy "Tour members open chat files" on storage.objects
  for select to authenticated using (bucket_id = 'tour-files' and public.tour_folder_member(name));
create policy "The uploader or the tour admin removes chat files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'tour-files' and public.tour_folder_member(name)
         and (owner_id = (select auth.uid())::text
              or public.tour_role(((storage.foldername(name))[1])::uuid) in ('owner', 'moderator')));
