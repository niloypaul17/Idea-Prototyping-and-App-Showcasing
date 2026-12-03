-- Delete my account (done by the delete-account Edge Function with the server key).
--
-- Deleting the auth user deletes the profile, and with it (on delete cascade) everything that is
-- theirs: posts they wrote, messages, trips, presence, ratings, ledger, relay hops, listings,
-- applications. Two columns used to block that: a request remembers who asked and who helped.
-- When that person leaves, the request stays for the other person's history, without their name.
alter table public.posts drop constraint posts_requester_id_fkey;
alter table public.posts add constraint posts_requester_id_fkey
  foreign key (requester_id) references public.profiles (id) on delete set null;
alter table public.posts drop constraint posts_helper_id_fkey;
alter table public.posts add constraint posts_helper_id_fkey
  foreign key (helper_id) references public.profiles (id) on delete set null;

-- Why this account can't be deleted right now (null = it can). Someone else is counting on them.
create function public.account_blockers(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when exists (
      select 1 from public.posts
      where status = 'matched' and p_user in (author_id, requester_id, helper_id)
    ) then 'You have a help in progress. Finish it (QR handshake) or cancel it first.'
    when exists (
      select 1 from public.relay_hops
      where carrier_id = p_user and status in ('accepted', 'carrying')
    ) then 'You are carrying part of a relay. Hand it over or say no first.'
  end;
$$;
revoke execute on function public.account_blockers(uuid) from public, anon, authenticated;
grant execute on function public.account_blockers(uuid) to service_role;

-- The function also clears the person's private files (CVs, chat photos), so it reads these.
grant select on public.applications, public.listings to service_role;
