-- Pin an event to the top of my own list. Only I see it (chat_prefs is my own business, like mute and archive).
alter table public.chat_prefs add column pinned_at timestamptz;

-- null keeps what it was. The new last value is optional, so phones with the older app keep working.
drop function public.set_chat_prefs(uuid, boolean, boolean);
create function public.set_chat_prefs(p_tour uuid, p_muted boolean default null, p_archived boolean default null, p_pinned boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_tour_member(p_tour) then raise exception 'You are not in this chat'; end if;
  insert into public.chat_prefs as c (user_id, tour_id, muted, archived_at, pinned_at)
  values (auth.uid(), p_tour, coalesce(p_muted, false), case when p_archived then now() end, case when p_pinned then now() end)
  on conflict (user_id, tour_id) do update set
    muted = coalesce(p_muted, c.muted),
    archived_at = case when p_archived is null then c.archived_at when p_archived then now() end,
    pinned_at = case when p_pinned is null then c.pinned_at when p_pinned then now() end;
end;
$$;

-- the same list as before, with pinned_at at the end
drop function public.my_chats(uuid);
create function public.my_chats(p_tour uuid default null)
returns table (id uuid, event_type text, title text, other_id uuid, other_name text, other_avatar text,
               last_at timestamptz, last_kind text, last_tag text, last_mine boolean, unread integer,
               muted boolean, archived boolean, can_write boolean, pinned_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, t.event_type, t.title, o.id, o.full_name, o.avatar,
         coalesce(l.created_at, t.created_at), l.kind, l.tag, l.author_id = auth.uid(),
         (select count(*)::integer from (
            select 1 from public.tour_messages x
            where x.tour_id = t.id and x.created_at > m.last_read_at and not x.silent and x.author_id is distinct from auth.uid()
            limit 100) q),
         coalesce(c.muted, false),
         coalesce(c.archived_at >= coalesce(l.created_at, t.created_at), false), -- a new message brings it back
         t.status <> 'cancelled' and public.chat_open(t.id),
         c.pinned_at
  from public.tour_members m
  join public.tours t on t.id = m.tour_id
  left join public.chat_prefs c on c.tour_id = t.id and c.user_id = m.user_id
  left join lateral (
    select p.id, p.full_name, p.avatar from public.tour_members om join public.profiles p on p.id = om.user_id
    where t.event_type = 'direct' and om.tour_id = t.id and om.user_id <> auth.uid() limit 1) o on true
  left join lateral (
    select x.kind, x.tag, x.author_id, x.created_at from public.tour_messages x
    where x.tour_id = t.id and not x.silent order by x.created_at desc limit 1) l on true
  where m.user_id = auth.uid() and (p_tour is null or t.id = p_tour)
  order by 7 desc limit 200;
$$;

revoke execute on function public.set_chat_prefs(uuid, boolean, boolean, boolean), public.my_chats(uuid) from public, anon;
grant execute on function public.set_chat_prefs(uuid, boolean, boolean, boolean), public.my_chats(uuid) to authenticated;
