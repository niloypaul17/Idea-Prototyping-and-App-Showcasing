-- Registration is closed while Haatmilao is in testing (owner, 4 Dec).
-- The database refuses every new account, whatever app or key is used, unless a main admin let that one
-- email in first (allow_signup). Existing accounts sign in as before. To open registration again later:
--   drop trigger registration_guard on auth.users;
-- and set TESTING = false in src/lib/testing.ts.

-- Emails allowed to register once. RLS on and no policies: nobody can read it through the API.
create table public.signup_allowlist (
  email text primary key check (email = lower(email)),
  added_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default now()
);
alter table public.signup_allowlist enable row level security;

-- the demo accounts, so a fresh project can still be seeded (scripts/seed-demo.mjs)
insert into public.signup_allowlist (email) values
  ('mitu.demo@haatmilao.test'), ('rafi.demo@haatmilao.test'), ('nusrat.demo@haatmilao.test'),
  ('tanvir.demo@haatmilao.test'), ('sadia.demo@haatmilao.test'), ('arif.demo@haatmilao.test'),
  ('arnob.admin@haatmilao.test'), ('niloy.admin@haatmilao.test')
on conflict do nothing;

-- A main admin lets one email register (a test account, or a judge who needs their own account).
create function public.allow_signup(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then raise exception 'Admins only'; end if;
  if coalesce(trim(p_email), '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Not an email address'; end if;
  insert into public.signup_allowlist (email, added_by)
  values (lower(trim(p_email)), auth.uid())
  on conflict (email) do nothing;
end;
$$;
revoke execute on function public.allow_signup(text) from public, anon;
grant execute on function public.allow_signup(text) to authenticated;

-- Runs before Supabase Auth saves a new account: refuse it unless its email is on the list.
-- The invite is used up, so it works once.
create function public.registration_guard()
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
  delete from public.signup_allowlist where email = lower(new.email);
  return new;
end;
$$;
revoke execute on function public.registration_guard() from public, anon, authenticated;

create trigger registration_guard
before insert on auth.users
for each row execute function public.registration_guard();
