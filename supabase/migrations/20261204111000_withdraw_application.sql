-- Applicants may withdraw (delete) their own application.
create policy "Applicants withdraw their own application" on public.applications
  for delete to authenticated using (applicant_id = auth.uid());
grant delete on public.applications to authenticated;
