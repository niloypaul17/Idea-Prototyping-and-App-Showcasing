-- The upload policy counted the post's files by reading storage.objects from inside a storage.objects policy, which
-- Postgres refuses (recursion). The count now comes from a function that runs outside the policy.
create function public.feed_file_count(p_post text) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from storage.objects o where o.bucket_id = 'feed-media' and (storage.foldername(o.name))[2] = p_post;
$$;
revoke execute on function public.feed_file_count from public, anon;
grant execute on function public.feed_file_count to authenticated;

drop policy "Add files to my pending feed post" on storage.objects;
create policy "Add files to my pending feed post" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feed-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.feed_posts p where p.id::text = (storage.foldername(name))[2] and p.author_id = (select auth.uid()) and p.status = 'pending')
    and public.feed_file_count((storage.foldername(name))[2]) < 5
  );
