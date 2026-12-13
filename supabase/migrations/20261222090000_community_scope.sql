-- Community scope: a game or a job / internship / to-let can belong to one community (a "circle" in the
-- database). Everyone still sees everything; the community only labels it and powers the filter.
-- null = open to everyone. Only a member of a community can tag it.
alter table public.hub_games add column if not exists circle_id uuid references public.circles (id) on delete set null;
alter table public.listings add column if not exists circle_id uuid references public.circles (id) on delete set null;
create index if not exists hub_games_circle on public.hub_games (circle_id) where circle_id is not null;
create index if not exists listings_circle on public.listings (circle_id) where circle_id is not null;

-- am I a member of this community?
create or replace function public.in_community(p_circle uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.circle_members m where m.circle_id = p_circle and m.user_id = auth.uid());
$$;
revoke execute on function public.in_community from public, anon;
grant execute on function public.in_community to authenticated;

-- tag (or untag) my own game, after submit_game
create or replace function public.set_game_community(p_game uuid, p_circle uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if p_circle is not null and not public.in_community(p_circle) then raise exception 'You are not in that community'; end if;
  update public.hub_games set circle_id = p_circle where id = p_game and owner_id = auth.uid();
  if not found then raise exception 'Not your game'; end if;
end $$;
revoke execute on function public.set_game_community from public, anon;
grant execute on function public.set_game_community to authenticated;

-- listings: the poster may only tag a community they are in
drop policy "Members post their own real listings" on public.listings;
create policy "Members post their own real listings" on public.listings
  for insert to authenticated
  with check (poster_id = auth.uid() and not is_demo and not featured
              and (circle_id is null or public.in_community(circle_id)));
drop policy "Posters edit their own listings" on public.listings;
create policy "Posters edit their own listings" on public.listings
  for update to authenticated using (poster_id = auth.uid())
  with check (poster_id = auth.uid() and not is_demo and not featured
              and (circle_id is null or public.in_community(circle_id)));
