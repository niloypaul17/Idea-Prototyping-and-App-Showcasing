-- Opportunities: jobs, internships and rooms to let (to-let). Free to post, free to apply.
--
-- Members post real listings. Demo listings (is_demo) use made-up organisations described only by
-- type and area (no real company names) and are labelled "Demo" in the app.
-- Applying: a note, plus a PDF CV for jobs/internships. The CV goes to a private storage bucket
-- that only the applicant and the person who posted the listing can open. For demo listings no
-- CV is uploaded (no real company would receive it); the application is kept so the flow can be shown.

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('job', 'internship', 'to_let')),
  title text not null check (char_length(title) between 3 and 80),
  org text not null default '' check (char_length(org) <= 60), -- e.g. "Software studio" or "House owner"
  area text not null default '' check (char_length(area) <= 60),
  field text check (field in ('software', 'design', 'marketing', 'teaching', 'finance', 'research', 'admin', 'other')),
  work_mode text check (work_mode in ('onsite', 'remote', 'hybrid')),
  paid boolean not null default true,
  pay_label text not null default '' check (char_length(pay_label) <= 40),
  rent integer check (rent between 0 and 500000), -- taka per month, to-let only
  for_whom text check (for_whom in ('anyone', 'female', 'male', 'family', 'students')),
  details text not null default '' check (char_length(details) <= 1200),
  apply_by date,
  is_demo boolean not null default false,
  featured boolean not null default false,
  poster_id uuid default auth.uid() references public.profiles (id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index listings_kind on public.listings (kind, created_at desc) where active;

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  applicant_id uuid not null references public.profiles (id) on delete cascade,
  note text not null default '' check (char_length(note) <= 500),
  cv_path text, -- <listing id>/<applicant id>.pdf in the private "cvs" bucket
  status text not null default 'sent' check (status in ('sent', 'seen', 'shortlisted', 'declined')),
  created_at timestamptz not null default now(),
  unique (listing_id, applicant_id)
);

create function public.is_listing_poster(p_listing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.listings where id = p_listing and poster_id = auth.uid());
$$;

alter table public.listings enable row level security;
alter table public.applications enable row level security;

create policy "Signed-in people see active listings and their own" on public.listings
  for select to authenticated using (active or poster_id = auth.uid());
create policy "Members post their own real listings" on public.listings
  for insert to authenticated with check (poster_id = auth.uid() and not is_demo and not featured);
create policy "Posters edit their own listings" on public.listings
  for update to authenticated using (poster_id = auth.uid())
  with check (poster_id = auth.uid() and not is_demo and not featured);
create policy "Posters delete their own listings" on public.listings
  for delete to authenticated using (poster_id = auth.uid());

create policy "Applicants and posters see applications" on public.applications
  for select to authenticated
  using (applicant_id = auth.uid() or public.is_listing_poster(listing_id));
-- applications are created and changed only through the functions below

grant select, insert, update, delete on public.listings to authenticated;
grant select on public.applications to authenticated;

-- ---------- Apply (free) ----------
create function public.apply_to_listing(p_listing uuid, p_note text, p_cv_path text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  l public.listings;
  v_path text := nullif(trim(coalesce(p_cv_path, '')), '');
  v_id uuid;
begin
  select * into l from public.listings where id = p_listing and active;
  if l.id is null then raise exception 'This listing is closed'; end if;
  if l.poster_id = auth.uid() then raise exception 'This is your own listing'; end if;
  if l.apply_by is not null and l.apply_by < current_date then raise exception 'The deadline has passed'; end if;
  if l.is_demo then
    v_path := null; -- demo: no CV is stored
  elsif v_path is not null and v_path <> format('%s/%s.pdf', l.id, auth.uid()) then
    raise exception 'CV upload not recognised';
  end if;
  if l.kind <> 'to_let' and not l.is_demo and v_path is null then
    raise exception 'Please attach your CV as a PDF';
  end if;
  insert into public.applications (listing_id, applicant_id, note, cv_path)
  values (l.id, auth.uid(), left(coalesce(trim(p_note), ''), 500), v_path)
  returning id into v_id;
  return v_id;
exception
  when unique_violation then raise exception 'You have already applied';
end;
$$;

-- The poster marks an application seen / shortlisted / declined
create function public.set_application_status(p_application uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('seen', 'shortlisted', 'declined') then raise exception 'Unknown status'; end if;
  update public.applications a set status = p_status
    where a.id = p_application and public.is_listing_poster(a.listing_id);
  if not found then raise exception 'Only the person who posted this can change it'; end if;
end;
$$;

grant execute on function public.is_listing_poster(uuid) to authenticated;
grant execute on function public.apply_to_listing(uuid, text, text) to authenticated;
grant execute on function public.set_application_status(uuid, text) to authenticated;

-- ---------- Private CV storage: <listing id>/<applicant id>.pdf, PDF only, max 2 MB ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cvs', 'cvs', false, 2097152, array['application/pdf'])
on conflict (id) do nothing;

create policy "Applicants upload their own CV to a real listing" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'cvs'
    and storage.filename(name) = auth.uid()::text || '.pdf'
    and exists (
      select 1 from public.listings l
      where l.id::text = (storage.foldername(name))[1] and l.active and not l.is_demo
        and l.kind <> 'to_let' and l.poster_id <> auth.uid()
    )
  );
create policy "Applicants and the poster open a CV" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'cvs'
    and (
      storage.filename(name) = auth.uid()::text || '.pdf'
      or public.is_listing_poster(((storage.foldername(name))[1])::uuid)
    )
  );
create policy "Applicants remove their own CV" on storage.objects
  for delete to authenticated
  using (bucket_id = 'cvs' and storage.filename(name) = auth.uid()::text || '.pdf');

-- ---------- Demo listings (made-up organisations, labelled Demo in the app) ----------
insert into public.listings
  (kind, title, org, area, field, work_mode, paid, pay_label, rent, for_whom, details, apply_by, is_demo, featured, poster_id)
values
  ('job', 'Junior React developer', 'Software studio', 'Banani, Dhaka', 'software', 'hybrid', true, '৳35,000–45,000 / month', null, null,
   'Build screens for a small web product with a team of four. You know HTML, CSS and some React. Two days a week in the office.', '2026-12-31', true, true, null),
  ('job', 'Part-time maths tutor (Class 9–10)', 'Coaching centre', 'Kuril, Dhaka', 'teaching', 'onsite', true, '৳8,000 / month', null, null,
   'Teach maths to small groups three evenings a week. Good for a university student near Kuril.', '2026-12-20', true, false, null),
  ('job', 'Social media assistant', 'Clothing shop', 'Bashundhara, Dhaka', 'marketing', 'hybrid', true, '৳12,000 / month', null, null,
   'Plan and post photos and short videos, answer messages politely in Bangla and English.', '2026-12-25', true, false, null),
  ('job', 'Data entry operator', 'Clinic', 'Uttara, Dhaka', 'admin', 'onsite', true, '৳15,000 / month', null, null,
   'Enter patient appointment records carefully. Morning shift, 6 days a week.', '2026-12-28', true, false, null),
  ('job', 'Freelance graphic designer', 'Event company', 'Gulshan, Dhaka', 'design', 'remote', true, '৳1,500 per design', null, null,
   'Posters and banners for weddings and corporate events. Send 3 samples in your CV.', null, true, false, null),
  ('job', 'Customer support (Bangla + English)', 'Online grocery', 'Mohakhali, Dhaka', 'other', 'onsite', true, '৳20,000 / month', null, null,
   'Help customers by chat and phone with orders and refunds. Training given.', '2027-01-05', true, false, null),

  ('internship', 'UI/UX design intern', 'Product studio', 'Banani, Dhaka', 'design', 'hybrid', true, '৳10,000 / month', null, null,
   '3 months. Learn user research, wireframes and Figma prototypes with a senior designer.', '2026-12-31', true, true, null),
  ('internship', 'Research assistant intern', 'Public-health NGO', 'Mohakhali, Dhaka', 'research', 'onsite', true, '৳8,000 / month', null, null,
   'Help with surveys and data cleaning for a community health project. Basic Excel needed.', '2026-12-22', true, false, null),
  ('internship', 'Flutter developer intern', 'Startup', 'Bashundhara, Dhaka', 'software', 'remote', true, '৳12,000 / month', null, null,
   'Fix bugs and build small features in a mobile app. Share a GitHub link in your note.', '2027-01-10', true, false, null),
  ('internship', 'Accounts intern', 'Trading company', 'Motijheel, Dhaka', 'finance', 'onsite', false, 'Unpaid · certificate', null, null,
   '2 months. Bookkeeping basics and invoices. Good for BBA students.', '2026-12-30', true, false, null),
  ('internship', 'Content writing intern (Bangla)', 'News portal', 'Karwan Bazar, Dhaka', 'marketing', 'remote', true, '৳6,000 / month', null, null,
   'Write short explainers in clear Bangla. 10 hours a week.', null, true, false, null),
  ('internship', 'Teaching volunteer intern', 'Community school', 'Kuril, Dhaka', 'teaching', 'onsite', false, 'Unpaid · transport covered', null, null,
   'Teach English to children two afternoons a week. Certificate after 2 months.', null, true, false, null),

  ('to_let', 'Room for a female student', 'House owner', 'Kuratoli, Dhaka', null, null, true, '', 6500, 'female',
   'Shared flat with two students, 5 minutes'' walk from the university. Gas and Wi-Fi included.', null, true, true, null),
  ('to_let', 'Single room for a working man', 'House owner', 'Kuril, Dhaka', null, null, true, '', 7000, 'male',
   'Room with a window and shared bath. Near the flyover bus stop.', null, true, false, null),
  ('to_let', '2-bed flat for a small family', 'House owner', 'Bashundhara R/A, Dhaka', null, null, true, '', 22000, 'family',
   'Third floor with a lift, 2 baths, balcony. Available from January.', null, true, false, null),
  ('to_let', 'Seat in a shared room', 'House owner', 'Nikunja, Dhaka', null, null, true, '', 4000, 'students',
   'One seat in a room for two students. Meals can be arranged.', null, true, false, null),
  ('to_let', 'Studio room with attached bath', 'House owner', 'Uttara Sector 7, Dhaka', null, null, true, '', 9500, 'anyone',
   'Small furnished room with its own bath and kitchen corner.', null, true, false, null),
  ('to_let', 'Sublet: room for 3 months', 'Tenant', 'Banani, Dhaka', null, null, true, '', 8000, 'anyone',
   'Furnished room while the tenant is away, January to March.', null, true, false, null);
