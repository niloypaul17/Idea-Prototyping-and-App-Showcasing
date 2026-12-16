-- 1) The AI check is optional for posts that are words only. Photos and videos are always checked (owner, 16 Dec).
--    A checked post carries extras.checked (the time), set here by the database so nobody can fake the tick.
-- 2) A new kind of community: game.
alter table public.circles drop constraint circles_kind_check;
alter table public.circles add constraint circles_kind_check
  check (kind in ('campus', 'office', 'neighbourhood', 'club', 'trip', 'other', 'game'));

-- every post published so far went through the check
alter table public.feed_posts disable trigger feed_posts_scan_lock;
update public.feed_posts set extras = extras || jsonb_build_object('checked', coalesce(published_at, created_at)) where status in ('published', 'hidden');
alter table public.feed_posts enable trigger feed_posts_scan_lock;

-- named so it runs after feed_posts_scan_lock. scan_tries > 0 means the checker is the one publishing it.
create function public.feed_stamp_checked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'pending' and new.status = 'published' and old.scan_tries > 0 then
    new.extras := new.extras || jsonb_build_object('checked', now());
  end if;
  return new;
end;
$$;
create trigger feed_posts_stamp_checked before update of status on public.feed_posts for each row execute function public.feed_stamp_checked();

create function public.publish_unchecked(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_banned(auth.uid()) then raise exception 'Post not found'; end if;
  -- not once the check has started (so a refused post cannot be slipped through), and never with files
  update public.feed_posts set status = 'published', published_at = now()
  where id = p_id and author_id = auth.uid() and status = 'pending' and scan_tries = 0 and media = '[]'::jsonb and not is_story;
  if not found then raise exception 'Post not found'; end if;
end;
$$;
revoke execute on function public.feed_stamp_checked, public.publish_unchecked from public, anon, authenticated;
grant execute on function public.publish_unchecked to authenticated;
