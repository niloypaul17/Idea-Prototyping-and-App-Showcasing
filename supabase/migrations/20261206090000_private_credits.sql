-- Privacy: a person's credit balance is theirs alone (owner, 4 Dec: "user can only see their private
-- information"). Until now every signed-in person could read every profile's `credits`.
-- Others can read only the public part of a profile; my own balance comes from my_credits().
-- Functions that move credits run as the owner (security definer), so they are not affected.

revoke select on public.profiles from authenticated;
grant select (id, full_name, bio, skills, verified, helps_given, rating_sum, rating_count, created_at)
  on public.profiles to authenticated;

create function public.my_credits()
returns integer language sql stable security definer set search_path = '' as $$
  select credits from public.profiles where id = auth.uid();
$$;

revoke execute on function public.my_credits() from public, anon;
grant execute on function public.my_credits() to authenticated;
