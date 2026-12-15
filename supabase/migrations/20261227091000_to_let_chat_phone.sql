-- To-let: a private chat per enquiry and an optional "Call" button.
--
-- Chat: each application (one person asking about one ad) has a thread between that person and the poster.
-- Plain text, kept by the database and protected by row rules (only those two people can read it). It is
-- NOT end-to-end locked like the tour chat. The first message is the application's own note.
-- Call: the poster ticks "Let people call me" (show_phone). The number is never in the listing row; a
-- signed-in member asks for it with listing_phone(), at most 20 times an hour.

alter table public.listings
  add column show_phone boolean not null default false,
  add constraint listings_phone_only_to_let check (not show_phone or kind = 'to_let');

create table public.application_messages (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index application_messages_thread on public.application_messages (application_id, created_at);
alter table public.application_messages enable row level security;

create function public.is_enquiry_member(p_application uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.applications a join public.listings l on l.id = a.listing_id
    where a.id = p_application and (a.applicant_id = auth.uid() or l.poster_id = auth.uid()));
$$;
revoke execute on function public.is_enquiry_member from public, anon;
grant execute on function public.is_enquiry_member to authenticated;

create policy "Only the two people in an enquiry read it" on public.application_messages
  for select to authenticated using (public.is_enquiry_member(application_id));
grant select on public.application_messages to authenticated;
alter publication supabase_realtime add table public.application_messages;

create function public.send_listing_message(p_application uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid;
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  if char_length(v_body) not between 1 and 1000 then raise exception 'Write 1 to 1000 characters'; end if;
  if not public.is_enquiry_member(p_application) then raise exception 'Chat not found'; end if;
  if not exists (select 1 from public.applications a join public.listings l on l.id = a.listing_id
                 where a.id = p_application and l.active) then raise exception 'This ad is closed'; end if;
  if (select count(*) from public.application_messages
      where sender_id = me and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Slow down a little: 20 messages a minute at most.';
  end if;
  insert into public.application_messages (application_id, sender_id, body) values (p_application, me, v_body)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.send_listing_message from public, anon;
grant execute on function public.send_listing_message to authenticated;

-- who asked for a number, to stop someone collecting them (nobody reads this table from the app)
create table public.phone_reveals (
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index phone_reveals_recent on public.phone_reveals (user_id, created_at desc);
alter table public.phone_reveals enable row level security;

create function public.listing_phone(p_listing uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  l public.listings;
  v_phone text;
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  select * into l from public.listings where id = p_listing and active and show_phone and kind = 'to_let';
  if l.id is null then return null; end if; -- no number is offered (same answer as for a closed ad)
  if (select count(*) from public.phone_reveals where user_id = me and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'You have asked for many numbers. Try again in a little while.';
  end if;
  select phone into v_phone from public.profile_private where user_id = l.poster_id;
  if v_phone is null then return null; end if;
  insert into public.phone_reveals (user_id, listing_id) values (me, l.id);
  return v_phone; -- stored as +8801XXXXXXXXX
end;
$$;
revoke execute on function public.listing_phone from public, anon;
grant execute on function public.listing_phone to authenticated;
