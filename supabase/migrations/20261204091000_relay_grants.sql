-- Grants for the Relay Chain (least privilege).
--
-- 1) Signed-in users may read relay_hops; RLS still limits each person to relays they are part of.
-- 2) The relay-plan Edge Function runs with the server key (role service_role). In this project
--    that role has no table access by default, so it gets read access to exactly the tables the
--    planner reads, plus permission to call store_relay_plan. Nothing else.

grant select on public.relay_hops to authenticated;

grant select on public.posts, public.post_locations, public.circle_members, public.trips,
  public.profiles, public.relay_declines to service_role;
grant execute on function public.store_relay_plan(uuid, jsonb) to service_role;
