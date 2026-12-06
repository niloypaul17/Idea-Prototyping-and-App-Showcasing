-- Owner, 7 Dec:
--  * Google sign-in opens the app at once. Date of birth, mobile and city are no longer needed to
--    start: the app asks for them later (Home card, Settings > Private details). So these columns
--    may be empty, and accept_terms records the "By continuing you agree" consent on first sign-in.
--  * The minimum age is 13 (no law asks for 18 here; Google accounts in Bangladesh need 13).
--  * contact_messages.user_id gets its index (every foreign key has one).

create index if not exists contact_messages_user on public.contact_messages (user_id);

alter table public.profile_private
  alter column birth_date drop not null,
  alter column phone drop not null,
  alter column city drop not null;

-- first sign-in (Google, or an older account): agree to the terms shown on the sign-in screen
create or replace function public.accept_terms(p_version text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if coalesce(p_version, '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Unknown terms version'; end if;
  insert into public.profile_private (user_id, terms_version) values (auth.uid(), p_version)
  on conflict (user_id) do update set terms_version = excluded.terms_version,
    terms_accepted_at = case when public.profile_private.terms_version = excluded.terms_version
                             then public.profile_private.terms_accepted_at else now() end,
    updated_at = now();
end;
$$;
revoke execute on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;

-- the same checks as before, with 13 as the minimum age
create or replace function public.save_private_profile(
  p_full_name text, p_birth_date date, p_phone text, p_city text, p_terms_version text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 60 or v_name ~ '[<>{}]' or v_name !~ '\w' then
    raise exception 'Write your full name (2 to 60 letters).';
  end if;
  if p_birth_date is null or p_birth_date < date '1900-01-01' then
    raise exception 'Write a real date of birth.';
  end if;
  if p_birth_date > (current_date - interval '13 years')::date then
    raise exception 'You must be at least 13 years old to use Haatmilao.';
  end if;
  if coalesce(p_phone, '') !~ '^\+8801[3-9][0-9]{8}$' then
    raise exception 'Write a Bangladeshi mobile number: +880 then 10 digits starting with 13 to 19.';
  end if;
  if not exists (select 1 from public.bd_places where name = p_city and kind <> 'spot') then
    raise exception 'Pick your city from the list.';
  end if;
  if exists (select 1 from public.profile_private where phone = p_phone and user_id <> auth.uid()) then
    raise exception 'This mobile number is already used by another account.';
  end if;
  if coalesce(p_terms_version, '') = '' then
    raise exception 'Please accept the Terms and the Privacy Policy.';
  end if;

  update public.profiles set full_name = v_name where id = auth.uid();
  insert into public.profile_private (user_id, birth_date, phone, city, terms_version)
  values (auth.uid(), p_birth_date, p_phone, p_city, p_terms_version)
  on conflict (user_id) do update set
    birth_date = excluded.birth_date, phone = excluded.phone, city = excluded.city,
    terms_version = excluded.terms_version,
    terms_accepted_at = case when public.profile_private.terms_version = excluded.terms_version
                             then public.profile_private.terms_accepted_at else now() end,
    updated_at = now();
end;
$$;
revoke execute on function public.save_private_profile(text, date, text, text, text) from public, anon;
grant execute on function public.save_private_profile(text, date, text, text, text) to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_birth date;
begin
  insert into public.profiles (id, full_name, verified, credits)
  values (
    new.id,
    left(regexp_replace(coalesce(m ->> 'full_name', m ->> 'name',
         split_part(coalesce(new.email, ''), '@', 1)), '[<>{}]', '', 'g'), 60),
    coalesce(new.email, '') ~* '\.(edu|edu\.bd|ac\.bd)$',
    3
  );
  insert into public.credit_ledger (user_id, amount, kind, note)
  values (new.id, 3, 'welcome', 'Welcome credits');

  begin
    v_birth := (m ->> 'birth_date')::date;
    if v_birth >= date '1900-01-01' and v_birth <= (current_date - interval '13 years')::date
       and coalesce(m ->> 'phone', '') ~ '^\+8801[3-9][0-9]{8}$'
       and exists (select 1 from public.bd_places where name = m ->> 'city' and kind <> 'spot')
       and coalesce(m ->> 'terms_version', '') <> '' then
      insert into public.profile_private (user_id, birth_date, phone, city, terms_version)
      values (new.id, v_birth, m ->> 'phone', m ->> 'city', m ->> 'terms_version')
      on conflict do nothing;
    end if;
  exception when others then
    null; -- bad or taken details: the app asks again after sign-in
  end;
  return new;
end;
$$;
