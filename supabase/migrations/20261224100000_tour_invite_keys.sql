-- A new member reads the chat history the moment they join (owner, 15 Dec).
-- A member's phone locks every chat key it holds with a random "invite secret". The secret is kept locked with
-- the tour key (so members can show the link again) and travels only in the invite link after the "#", which no
-- server ever receives. Someone who joins with the link unlocks the keys on their own phone; the server stores
-- only locked data and never sees the secret. When a member leaves, the locked copies are deleted, so the
-- old link no longer opens anything and the next link gets a new secret.
alter table public.tours
  add column invite_secret_enc text check (invite_secret_enc ~ '^[A-Za-z0-9+/=]{40,120}$'),
  add column invite_secret_version integer;

create table public.tour_invite_keys (
  tour_id uuid not null references public.tours (id) on delete cascade,
  version integer not null check (version >= 1),
  wrapped text not null check (wrapped ~ '^[A-Za-z0-9+/=]{40,120}$'), -- iv + chat key locked with the invite secret
  primary key (tour_id, version)
);
alter table public.tour_invite_keys enable row level security;
create policy "Members read the locked invite keys" on public.tour_invite_keys
  for select to authenticated using (public.is_tour_member(tour_id));
grant select on public.tour_invite_keys to authenticated;

-- store the secret (first member wins) and the locked keys. A call that carries a different locked secret than
-- the stored one adds nothing and gets false back: the app then reads the stored one and tries again.
create function public.set_tour_invite(p_tour uuid, p_version integer, p_secret_enc text, p_rows jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r jsonb; stored text; v_max integer;
begin
  if not public.is_tour_member(p_tour) then raise exception 'You are not in this tour'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 300 then raise exception 'Bad request'; end if;
  select invite_secret_enc, key_version into stored, v_max from public.tours where id = p_tour for update;
  if stored is null then
    update public.tours set invite_secret_enc = p_secret_enc, invite_secret_version = p_version where id = p_tour;
  elsif stored <> p_secret_enc then
    return false;
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    if (r->>'version')::integer between 1 and v_max then
      insert into public.tour_invite_keys (tour_id, version, wrapped)
      values (p_tour, (r->>'version')::integer, r->>'wrapped')
      on conflict do nothing;
    end if;
  end loop;
  return true;
end;
$$;
revoke execute on function public.set_tour_invite(uuid, integer, text, jsonb) from public, anon;
grant execute on function public.set_tour_invite(uuid, integer, text, jsonb) to authenticated;

-- someone left: also forget the invite secret and its locked keys (the new link gets a new secret)
create or replace function public.tour_member_left()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.tours set key_rotate = true where id = old.tour_id and key_version > 0;
  update public.tours set invite_secret_enc = null, invite_secret_version = null where id = old.tour_id;
  delete from public.tour_invite_keys where tour_id = old.tour_id;
  return old;
end;
$$;
