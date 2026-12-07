-- Test of the emailed code for Google sign-ups (migration 20261213100000_email_code.sql).
-- One transaction, ROLLED BACK: nothing is kept.
-- Run: npx supabase db query --remote --yes -f tests/sql/email_code.test.sql  (no ERROR = pass)
begin;

do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  failed boolean;
begin
  assert mitu is not null, 'demo user missing';
  update public.profile_private set email_code_at = null where user_id = mitu;

  -- signed in with Google only: the database refuses to mark the email as checked
  perform set_config('request.jwt.claims',
    json_build_object('sub', mitu, 'amr', json_build_array(json_build_object('method', 'oauth', 'timestamp', 1)))::text, true);
  failed := false;
  begin perform public.confirm_email_by_code(); exception when others then failed := true; end;
  assert failed, 'a Google session alone cannot mark the email as checked';
  assert (select email_code_at from public.profile_private where user_id = mitu) is null, 'still not checked';

  -- after the 6-digit code from the email: marked
  perform set_config('request.jwt.claims',
    json_build_object('sub', mitu, 'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', 1)))::text, true);
  perform public.confirm_email_by_code();
  assert (select email_code_at from public.profile_private where user_id = mitu) is not null, 'checked after the code';

  -- nobody signed in: refused
  perform set_config('request.jwt.claims', '{}', true);
  failed := false;
  begin perform public.confirm_email_by_code(); exception when others then failed := true; end;
  assert failed, 'signed-out calls are refused';
end $$;

rollback;
