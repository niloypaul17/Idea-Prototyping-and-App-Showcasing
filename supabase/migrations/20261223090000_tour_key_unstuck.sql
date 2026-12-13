-- Tour chat without waiting (owner, 13 Dec). A member whose phone holds no key for the tour's current
-- version (new member, new phone, nobody else online) asks for a fresh one. The phone then makes the key
-- and locks it for every member's device with their public keys, so it needs nobody else online. Still
-- end-to-end: the server only ever sees locked keys. Older messages stay readable on the devices that
-- already hold their keys (and open for the others as soon as a holder is online).
create function public.request_tour_key_rotation(p_tour uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_tour_member(p_tour) then raise exception 'You are not in this tour'; end if;
  update public.tours set key_rotate = true
  where id = p_tour and status <> 'cancelled' and key_version > 0 and not key_rotate;
end;
$$;
revoke execute on function public.request_tour_key_rotation(uuid) from public, anon;
grant execute on function public.request_tour_key_rotation(uuid) to authenticated;
