-- Tuition: "Tutor wanted" and "I can teach", a third kind of work ad. It uses what is there already: rent is the pay a month,
-- for_whom who is preferred as a tutor, work_mode where (onsite: at home or in the area, remote: online, hybrid: both), and the
-- private chat of the rooms. No CV.
alter table public.listings drop constraint listings_kind_check;
alter table public.listings add constraint listings_kind_check check (kind in ('job', 'internship', 'to_let', 'tuition'));
alter table public.listings
  add column side text check (side in ('wanted', 'teach')),
  add column level text check (level in ('play', '1-5', '6-8', 'ssc', 'hsc', 'admission', 'university', 'other')),
  add column subjects text[] not null default '{}' check (cardinality(subjects) <= 8 and char_length(array_to_string(subjects, ',')) <= 200),
  add column medium text check (medium in ('bangla', 'english_version', 'english', 'madrasa', 'any')),
  add column days smallint check (days between 1 and 7);
-- "is true": without a side, a class or a pay the comparison is null, and a check accepts null
alter table public.listings add constraint listings_tuition check (case when kind = 'tuition'
  then (side is not null and level is not null and medium is not null and days is not null and rent > 0 and work_mode is not null
        and cardinality(subjects) >= 1 and for_whom in ('anyone', 'female', 'male') and not show_phone and cardinality(photos) = 0) is true
  else side is null and level is null and medium is null and days is null and cardinality(subjects) = 0 end);

-- a CV goes to jobs and internships only
drop policy "Applicants upload their own CV to a real listing" on storage.objects;
create policy "Applicants upload their own CV to a real listing" on storage.objects for insert to authenticated with check (
  bucket_id = 'cvs' and storage.filename(name) = auth.uid()::text || '.pdf' and exists (
    select 1 from public.listings l where l.id::text = (storage.foldername(objects.name))[1] and l.active and not l.is_demo
      and l.kind in ('job', 'internship') and l.poster_id <> auth.uid()));

-- Small changes inside functions that are long: each text must be there exactly once, or this migration stops.
create function pg_temp.change(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn::regproc);
begin
  if (length(d) - length(replace(d, p_old, ''))) <> length(p_old) then raise exception '% has changed, check this migration', p_fn; end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.change('public.apply_to_listing', $x$l.kind <> 'to_let' and not l.is_demo$x$, $x$l.kind in ('job', 'internship') and not l.is_demo$x$);
select pg_temp.change('public.send_listing_message', $x$'/to-let/' || v_listing$x$,
  $x$(select case when kind = 'to_let' then '/to-let/' else '/opportunities/' end from public.listings where id = v_listing) || v_listing$x$);
select pg_temp.change('public.on_application', $x$when l.kind = 'to_let' then 'New enquiry'$x$, $x$when l.kind in ('to_let', 'tuition') then 'New enquiry'$x$);
-- cards in posts and stories
select pg_temp.change('public.event_card', $x$'job', 'to_let')$x$, $x$'job', 'to_let', 'tuition')$x$);
select pg_temp.change('public.event_card', $x$(kind = 'to_let') = (k = 'to_let')$x$, $x$case when kind = 'internship' then 'job' else kind end = k$x$);
select pg_temp.change('public.event_card', $x$'rent', l.rent,$x$, $x$'rent', l.rent, 'type', l.side,$x$);
select pg_temp.change('public.set_post_extras_base', $x$'job', 'to_let'$x$, $x$'job', 'to_let', 'tuition'$x$);
drop function pg_temp.change(text, text, text);
