-- Registration opens, and every account gets private details: birth date (18+), a Bangladeshi mobile
-- number, a city, the accepted terms version, a CV and the colour theme.
-- These live in their own table, readable only by the owner (and main admins), never by other members.

-- 1. Registration is open: drop the testing guard (the allow-list table stays, unused).
drop trigger if exists registration_guard on auth.users;
drop function if exists public.registration_guard();

-- 2. Places in Bangladesh: all 64 district towns, other big towns and well-known trip spots.
-- Used by the city picker at sign-up and by the tour planner's map. Everyone may read it.
create table public.bd_places (
  id serial primary key,
  name text not null unique,
  kind text not null check (kind in ('city', 'town', 'spot')),
  division text not null,
  lat double precision not null check (lat between 20 and 27),
  lng double precision not null check (lng between 88 and 93)
);
alter table public.bd_places enable row level security;
create policy "Anyone reads places" on public.bd_places for select to anon, authenticated using (true);
grant select on public.bd_places to anon, authenticated;

insert into public.bd_places (name, kind, division, lat, lng) values
-- Dhaka division
('Dhaka','city','Dhaka',23.8103,90.4125),('Gazipur','city','Dhaka',23.9999,90.4203),
('Narayanganj','city','Dhaka',23.6238,90.5000),('Narsingdi','city','Dhaka',23.9322,90.7151),
('Manikganj','city','Dhaka',23.8617,90.0003),('Munshiganj','city','Dhaka',23.5422,90.5305),
('Tangail','city','Dhaka',24.2513,89.9167),('Kishoreganj','city','Dhaka',24.4449,90.7766),
('Faridpur','city','Dhaka',23.6070,89.8429),('Gopalganj','city','Dhaka',23.0050,89.8266),
('Madaripur','city','Dhaka',23.1641,90.1897),('Rajbari','city','Dhaka',23.7574,89.6444),
('Shariatpur','city','Dhaka',23.2423,90.4348),
-- Mymensingh division
('Mymensingh','city','Mymensingh',24.7471,90.4203),('Jamalpur','city','Mymensingh',24.9375,89.9372),
('Netrokona','city','Mymensingh',24.8835,90.7290),('Sherpur','city','Mymensingh',25.0205,90.0153),
-- Chattogram division
('Chattogram','city','Chattogram',22.3569,91.7832),('Cox''s Bazar','city','Chattogram',21.4272,92.0058),
('Cumilla','city','Chattogram',23.4607,91.1809),('Feni','city','Chattogram',23.0159,91.3976),
('Noakhali','city','Chattogram',22.8696,91.0995),('Lakshmipur','city','Chattogram',22.9447,90.8282),
('Chandpur','city','Chattogram',23.2333,90.6712),('Brahmanbaria','city','Chattogram',23.9571,91.1119),
('Rangamati','city','Chattogram',22.6533,92.1789),('Khagrachhari','city','Chattogram',23.1193,91.9847),
('Bandarban','city','Chattogram',22.1953,92.2184),
-- Rajshahi division
('Rajshahi','city','Rajshahi',24.3745,88.6042),('Natore','city','Rajshahi',24.4206,89.0003),
('Naogaon','city','Rajshahi',24.7936,88.9318),('Chapainawabganj','city','Rajshahi',24.5965,88.2775),
('Pabna','city','Rajshahi',24.0064,89.2372),('Sirajganj','city','Rajshahi',24.4534,89.7007),
('Bogura','city','Rajshahi',24.8465,89.3773),('Joypurhat','city','Rajshahi',25.0968,89.0227),
-- Khulna division
('Khulna','city','Khulna',22.8456,89.5403),('Jashore','city','Khulna',23.1664,89.2081),
('Satkhira','city','Khulna',22.7185,89.0705),('Bagerhat','city','Khulna',22.6516,89.7859),
('Narail','city','Khulna',23.1725,89.5127),('Magura','city','Khulna',23.4873,89.4198),
('Jhenaidah','city','Khulna',23.5450,89.1726),('Kushtia','city','Khulna',23.9013,89.1204),
('Chuadanga','city','Khulna',23.6402,88.8418),('Meherpur','city','Khulna',23.7622,88.6318),
-- Barishal division
('Barishal','city','Barishal',22.7010,90.3535),('Bhola','city','Barishal',22.6859,90.6482),
('Patuakhali','city','Barishal',22.3596,90.3299),('Pirojpur','city','Barishal',22.5841,89.9720),
('Jhalokathi','city','Barishal',22.6406,90.1987),('Barguna','city','Barishal',22.1592,90.1255),
-- Sylhet division
('Sylhet','city','Sylhet',24.8949,91.8687),('Moulvibazar','city','Sylhet',24.4829,91.7774),
('Habiganj','city','Sylhet',24.3745,91.4155),('Sunamganj','city','Sylhet',25.0658,91.3950),
-- Rangpur division
('Rangpur','city','Rangpur',25.7439,89.2752),('Dinajpur','city','Rangpur',25.6217,88.6354),
('Kurigram','city','Rangpur',25.8054,89.6362),('Gaibandha','city','Rangpur',25.3297,89.5430),
('Nilphamari','city','Rangpur',25.9310,88.8560),('Lalmonirhat','city','Rangpur',25.9923,89.2847),
('Thakurgaon','city','Rangpur',26.0337,88.4617),('Panchagarh','city','Rangpur',26.3411,88.5542),
-- other big towns
('Savar','town','Dhaka',23.8583,90.2667),('Tongi','town','Dhaka',23.8915,90.4023),
('Keraniganj','town','Dhaka',23.6980,90.3460),('Ashulia','town','Dhaka',23.8988,90.3227),
('Bhairab','town','Dhaka',24.0524,90.9764),('Sreemangal','town','Sylhet',24.3065,91.7296),
('Teknaf','town','Chattogram',20.8624,92.3058),('Sitakunda','town','Chattogram',22.6195,91.6620),
('Saidpur','town','Rangpur',25.7780,88.8915),('Ishwardi','town','Rajshahi',24.1291,89.0661),
('Benapole','town','Khulna',23.0435,88.8997),('Mongla','town','Khulna',22.4876,89.6015),
('Kuakata','town','Barishal',21.8167,90.1210),('Sonargaon','town','Dhaka',23.6470,90.6000),
-- trip spots (for tours)
('Saint Martin''s Island','spot','Chattogram',20.6270,92.3229),('Sajek Valley','spot','Chattogram',23.3820,92.2938),
('Sundarbans (Karamjal)','spot','Khulna',22.4300,89.5900),('Lawachara National Park','spot','Sylhet',24.3200,91.7850),
('Ratargul Swamp Forest','spot','Sylhet',25.0010,91.9230),('Jaflong','spot','Sylhet',25.1630,92.0180),
('Bichanakandi','spot','Sylhet',25.1830,91.8920),('Lalakhal','spot','Sylhet',25.1110,92.1650),
('Tanguar Haor','spot','Sylhet',25.1500,91.0800),('Nilgiri','spot','Chattogram',21.9230,92.3730),
('Nafakhum','spot','Chattogram',21.7150,92.5320),('Boga Lake','spot','Chattogram',21.9800,92.4700),
('Kaptai Lake','spot','Chattogram',22.5000,92.2200),('Alutila Cave','spot','Chattogram',23.1000,91.9300),
('Kuakata Sea Beach','spot','Barishal',21.8130,90.1260),('Paharpur Buddhist Vihara','spot','Rajshahi',25.0310,88.9770),
('Mahasthangarh','spot','Rajshahi',24.9620,89.3430),('Panam City','spot','Dhaka',23.6560,90.6050),
('Lalbagh Fort','spot','Dhaka',23.7190,90.3880),('Ahsan Manzil','spot','Dhaka',23.7086,90.4060),
('Sixty Dome Mosque','spot','Khulna',22.6740,89.7420),('Inani Beach','spot','Chattogram',21.2290,92.0440),
('Himchari','spot','Chattogram',21.3580,92.0230),('Patenga Beach','spot','Chattogram',22.2350,91.7920),
('Foy''s Lake','spot','Chattogram',22.3720,91.7900),('Madhabkunda Waterfall','spot','Sylhet',24.6380,92.2210),
('Kantajew Temple','spot','Rangpur',25.7900,88.6680),('Tajhat Palace','spot','Rangpur',25.7270,89.2620),
('Nijhum Dwip','spot','Chattogram',22.0520,91.0100),('Hakaluki Haor','spot','Sylhet',24.6500,92.0200),
('Bhawal National Park','spot','Dhaka',24.1000,90.4000),('Cox''s Bazar Sea Beach','spot','Chattogram',21.4180,91.9800);

-- 3. Private details, one row per person.
create table public.profile_private (
  user_id uuid primary key references auth.users (id) on delete cascade,
  birth_date date not null,
  phone text not null unique check (phone ~ '^\+8801[3-9][0-9]{8}$'),
  city text not null references public.bd_places (name) on update cascade,
  terms_version text not null,
  terms_accepted_at timestamptz not null default now(),
  cv_path text, -- in the private "cvs" bucket, folder = my id
  theme text not null default 'green'
    check (theme in ('green', 'blue', 'red', 'orange', 'teal', 'rose')),
  email_updates boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.profile_private enable row level security;
create policy "I read my private details; main admins too" on public.profile_private
  for select to authenticated using (user_id = (select auth.uid()) or public.is_app_admin());
-- changes go through save_private_profile / set_theme / set_cv, which check every value
grant select on public.profile_private to authenticated;

-- Save (or change) my private details. Friendly errors, the same rules as the app shows.
create function public.save_private_profile(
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
  if p_birth_date > (current_date - interval '18 years')::date then
    raise exception 'You must be at least 18 years old to use Haatmilao.';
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

create function public.set_theme(p_theme text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_theme not in ('green', 'blue', 'red', 'orange', 'teal', 'rose') then raise exception 'Unknown theme'; end if;
  update public.profile_private set theme = p_theme, updated_at = now() where user_id = auth.uid();
end;
$$;
revoke execute on function public.set_theme(text) from public, anon;
grant execute on function public.set_theme(text) to authenticated;

create function public.set_email_updates(p_on boolean)
returns void language sql security definer set search_path = '' as $$
  update public.profile_private set email_updates = coalesce(p_on, true), updated_at = now()
  where user_id = auth.uid();
$$;
revoke execute on function public.set_email_updates(boolean) from public, anon;
grant execute on function public.set_email_updates(boolean) to authenticated;

-- 4. New accounts: copy the sign-up form's details when they are all valid. If anything is missing
-- (a Google sign-up), the app asks for it on the "Finish your profile" screen instead.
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
    if v_birth >= date '1900-01-01' and v_birth <= (current_date - interval '18 years')::date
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

-- 5. Demo accounts get complete details so they open straight into the app.
insert into public.profile_private (user_id, birth_date, phone, city, terms_version)
select u.id, date '2002-01-15', '+88017' || lpad((row_number() over (order by u.email))::text, 8, '0'),
       'Dhaka', '2026-12-07'
from auth.users u
where u.email like '%@haatmilao.test'
on conflict do nothing;
