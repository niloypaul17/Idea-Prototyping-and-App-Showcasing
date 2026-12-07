-- Messenger-style tour chat: pinned messages, the chat's background and its one-tap emoji.
-- Any member can pin or unpin a message (like Messenger) and change the background or the emoji;
-- these are shared with everyone in the tour. Replies need nothing here: the quoted text travels
-- inside the encrypted message, so the server never sees it.

alter table public.tours
  add column chat_bg text not null default 'plain'
    check (chat_bg in ('plain', 'mint', 'dusk', 'sand', 'sky', 'rose', 'night', 'dots')),
  add column chat_emoji text not null default '👍' check (char_length(chat_emoji) between 1 and 16);

alter table public.tour_messages
  add column pinned_at timestamptz,
  add column pinned_by uuid references public.profiles (id) on delete set null;
create index tour_messages_pinned on public.tour_messages (tour_id, pinned_at desc) where pinned_at is not null;
create index tour_messages_pinned_by on public.tour_messages (pinned_by);

-- pin (true) or unpin (false) a message of a tour I am in
create function public.pin_tour_message(p_id uuid, p_pin boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.tour_messages;
begin
  select * into v from public.tour_messages where id = p_id;
  if v.id is null or not public.is_tour_member(v.tour_id) then raise exception 'Message not found'; end if;
  if v.kind in ('system') then raise exception 'This message cannot be pinned'; end if;
  if p_pin and (select count(*) from public.tour_messages where tour_id = v.tour_id and pinned_at is not null) >= 20 then
    raise exception 'Up to 20 pinned messages. Unpin one first.';
  end if;
  update public.tour_messages
     set pinned_at = case when p_pin then now() end,
         pinned_by = case when p_pin then auth.uid() end
   where id = p_id;
end;
$$;
revoke execute on function public.pin_tour_message(uuid, boolean) from public, anon;
grant execute on function public.pin_tour_message(uuid, boolean) to authenticated;

-- the chat's background and one-tap emoji (null keeps the current one)
create function public.set_tour_chat_look(p_tour uuid, p_bg text, p_emoji text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_tour_member(p_tour) then raise exception 'Tour not found'; end if;
  update public.tours
     set chat_bg = coalesce(p_bg, chat_bg),
         chat_emoji = coalesce(nullif(btrim(p_emoji), ''), chat_emoji)
   where id = p_tour;
end;
$$;
revoke execute on function public.set_tour_chat_look(uuid, text, text) from public, anon;
grant execute on function public.set_tour_chat_look(uuid, text, text) to authenticated;

-- pins and look changes arrive live
alter publication supabase_realtime add table public.tours;
