-- Registration is closed again while Haatmilao is in testing (owner, 15 Dec). The database refuses every NEW
-- account (email, Google, any app or key) unless a main admin let that email in first with allow_signup().
-- Accounts that already exist sign in as before: the guard runs only when a brand-new auth user is created.
-- To open registration later: drop trigger registration_guard on auth.users; and set TESTING = false in src/lib/testing.ts.
-- (signup_allowlist and allow_signup() from migration 20261207090000 are still there.)
create or replace function public.registration_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null
     or not exists (select 1 from public.signup_allowlist where email = lower(new.email)) then
    raise exception 'Registration is closed while Haatmilao is in testing';
  end if;
  delete from public.signup_allowlist where email = lower(new.email); -- an invite works once
  return new;
end;
$$;
revoke execute on function public.registration_guard() from public, anon, authenticated;

drop trigger if exists registration_guard on auth.users;
create trigger registration_guard
before insert on auth.users
for each row execute function public.registration_guard();
