-- Main admins can open any circle's admin screen (Admin panel > Circles > Manage), also a circle they
-- are not a member of: they may read its name, its member list (names and roles are public anyway)
-- and its announcements. Ordinary people still see only their own circles. Writes still go through
-- the checked functions (set_member_role, remove_member, post_announcement, ...).
create policy "Main admins see every circle" on public.circles
  for select to authenticated using (public.is_app_admin());

create policy "Main admins see every circle's members" on public.circle_members
  for select to authenticated using (public.is_app_admin());

create policy "Main admins read every circle's announcements" on public.circle_announcements
  for select to authenticated using (public.is_app_admin());
