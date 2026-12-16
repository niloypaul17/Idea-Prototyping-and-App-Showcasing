-- Notifications for reactions, shares and new followers. One person, one post (or follow), one notice a day,
-- so tapping like on and off cannot fill someone's list.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('mention', 'everyone', 'tour', 'admin', 'enquiry', 'feed_comment', 'people', 'like', 'share'));

create function public.notify_once(p_to uuid, p_from uuid, p_kind text, p_title text, p_text text, p_link text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_body text := left(coalesce((select full_name from public.profiles where id = p_from), 'Someone') || p_text, 200);
begin
  if p_to is null or p_from is null or p_to = p_from then return; end if;
  if exists (select 1 from public.notifications where user_id = p_to and kind = p_kind and link = p_link
             and body = v_body and created_at > now() - interval '1 day') then return; end if;
  insert into public.notifications (user_id, kind, title, body, link) values (p_to, p_kind, p_title, v_body, p_link);
end;
$$;

create function public.on_feed_reaction() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_once((select author_id from public.feed_posts where id = new.post_id), new.user_id,
    'like', 'New reaction', ' reacted to your post.', '/feed/' || new.post_id::text);
  return new;
end;
$$;
create trigger feed_reaction_notice after insert on public.feed_reactions
  for each row execute function public.on_feed_reaction();

create function public.on_follow() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- a request to a private account already has its own notice (follow_user)
  if new.status = 'accepted' then
    perform public.notify_once(new.followee_id, new.follower_id, 'people', 'New follower', ' follows you.', '/u/' || new.follower_id::text);
  end if;
  return new;
end;
$$;
create trigger follow_notice after insert on public.follows for each row execute function public.on_follow();

-- called after someone shares a post's link
create function public.share_post(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.can_see_post(p_post) then raise exception 'Post not found'; end if;
  perform public.notify_once((select author_id from public.feed_posts where id = p_post and status = 'published'),
    auth.uid(), 'share', 'Your post was shared', ' shared your post.', '/feed/' || p_post::text);
end;
$$;

revoke execute on function public.notify_once, public.on_feed_reaction, public.on_follow, public.share_post
  from public, anon, authenticated;
grant execute on function public.share_post to authenticated;
