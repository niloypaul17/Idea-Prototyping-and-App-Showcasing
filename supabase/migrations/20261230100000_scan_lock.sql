-- Once the AI check has started on a post, what it is checking can no longer change. Without this, the author
-- could add a photo, words or a tag (or swap a file) during the check and have it published unread.
create function public.lock_scanned_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.scan_tries > 0 and (new.media is distinct from old.media or new.extras is distinct from old.extras or new.body is distinct from old.body) then
    raise exception 'This post is already being checked';
  end if;
  return new;
end;
$$;
create trigger feed_posts_scan_lock before update on public.feed_posts for each row execute function public.lock_scanned_post();

create function public.lock_scanned_mention() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.feed_posts where id = new.post_id and scan_tries > 0) then
    raise exception 'This post is already being checked';
  end if;
  return new;
end;
$$;
create trigger post_mentions_scan_lock before insert on public.post_mentions for each row execute function public.lock_scanned_mention();

-- files: add them only before the check starts (a removed file cannot be put back under the same name)
create function public.unscanned_post(p_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.feed_posts where id::text = p_id and author_id = auth.uid() and status = 'pending' and scan_tries = 0);
$$;
revoke execute on function public.lock_scanned_post, public.lock_scanned_mention, public.unscanned_post from public, anon, authenticated;
grant execute on function public.unscanned_post to authenticated;

drop policy "Add files to my pending feed post" on storage.objects;
create policy "Add files to my pending feed post" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feed-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.unscanned_post((storage.foldername(name))[2])
    and (select count(*) from storage.objects o where o.bucket_id = 'feed-media' and (storage.foldername(o.name))[2] = (storage.foldername(name))[2]) < 5
  );
