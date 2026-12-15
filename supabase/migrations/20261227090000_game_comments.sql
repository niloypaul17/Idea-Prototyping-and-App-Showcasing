-- Comments on community games. Plain text, no links to unknown sites (hub_text_ok), 20 seconds apart,
-- only on live (approved) games. Everyone signed in can read them; the author, the game's owner and
-- admins can delete one. Written and deleted only through the two functions below.

create table public.hub_comments (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.hub_games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index hub_comments_game on public.hub_comments (game_id, created_at desc);
alter table public.hub_comments enable row level security;

-- a comment is visible when its game is (approved, or mine, or I am an admin)
create policy "See comments of games I can see" on public.hub_comments
  for select to authenticated
  using (exists (select 1 from public.hub_games g where g.id = game_id
                 and (g.status = 'approved' or g.owner_id = (select auth.uid()) or public.is_app_admin())));
grant select on public.hub_comments to authenticated;

create function public.comment_game(p_id uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid;
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  if char_length(v_body) not between 1 and 500 then raise exception 'Write 1 to 500 characters'; end if;
  if not public.hub_text_ok(v_body) then raise exception 'Links to other sites are not allowed in comments'; end if;
  if not exists (select 1 from public.hub_games where id = p_id and status = 'approved') then raise exception 'Game not found'; end if;
  if exists (select 1 from public.hub_comments where user_id = me and created_at > now() - interval '20 seconds') then
    raise exception 'Wait a few seconds before the next comment';
  end if;
  insert into public.hub_comments (game_id, user_id, body) values (p_id, me, v_body) returning id into v_id;
  return v_id;
end;
$$;

create function public.delete_comment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.hub_comments c
  where c.id = p_id
    and (c.user_id = auth.uid()
         or exists (select 1 from public.hub_games g where g.id = c.game_id and g.owner_id = auth.uid())
         or public.is_app_admin());
  if not found then raise exception 'Comment not found'; end if;
end;
$$;

-- the stars each COMMENTER gave, shown beside their comment. Only people who wrote a comment on the game appear:
-- ratings of everyone else stay private (the app cannot read hub_ratings directly)
create function public.game_comment_stars(p_id uuid) returns table (user_id uuid, stars integer)
language sql stable security definer set search_path = '' as $$
  select r.user_id, r.stars from public.hub_ratings r
  where r.game_id = p_id
    and exists (select 1 from public.hub_comments c where c.game_id = p_id and c.user_id = r.user_id)
    and exists (select 1 from public.hub_games g where g.id = p_id and (g.status = 'approved' or g.owner_id = auth.uid() or public.is_app_admin()))
$$;

revoke execute on function public.comment_game, public.delete_comment, public.game_comment_stars from public, anon;
grant execute on function public.comment_game, public.delete_comment, public.game_comment_stars to authenticated;
