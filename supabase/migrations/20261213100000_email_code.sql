-- Google sign-ups also confirm their email with a 6-digit code (owner's rule: every new account gets a code).
-- profile_private.email_code_at is set once, by confirm_email_by_code(), and only when the session itself
-- came from the emailed code: the token's "amr" (how this session signed in) must say otp / magic link.
-- So the app cannot just claim it; it has to really verify the code with Supabase Auth first.

alter table public.profile_private add column email_code_at timestamptz;

-- people who signed up with email and password already confirmed their address that way
update public.profile_private pp set email_code_at = u.email_confirmed_at
from auth.users u
where u.id = pp.user_id and u.email_confirmed_at is not null
  and coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'email';

create function public.confirm_email_by_code()
returns void language plpgsql security definer set search_path = '' as $$
declare
  amr jsonb := coalesce(auth.jwt() -> 'amr', '[]'::jsonb);
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not (amr @> '[{"method":"otp"}]' or amr @> '[{"method":"magiclink"}]' or amr @> '[{"method":"email/signup"}]') then
    raise exception 'Enter the 6-digit code from your email first' using errcode = '22023';
  end if;
  update public.profile_private set email_code_at = coalesce(email_code_at, now()) where user_id = auth.uid();
end $$;

revoke execute on function public.confirm_email_by_code() from public, anon;
grant execute on function public.confirm_email_by_code() to authenticated;
