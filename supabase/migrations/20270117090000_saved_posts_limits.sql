-- Saved posts, and higher limits for posts (owner, 2 Jan 2027): 30 files of any kind and 20,000 letters. A video in a story
-- is at most 90 seconds long. Only adds and widens: no post or file that is there is changed.
-- RELEASE ORDER: this, then the functions, then the website.
create or replace function pg_temp.change(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn::regproc);
begin
  if (length(d) - length(replace(d, p_old, ''))) <> length(p_old) then raise exception '% has changed, check this migration', p_fn; end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------- saved posts: a list only its owner sees. The author of a post is not told.
create table public.saved_posts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index saved_posts_newest on public.saved_posts (user_id, saved_at desc);
create index saved_posts_post on public.saved_posts (post_id);
alter table public.saved_posts enable row level security;
revoke all on public.saved_posts from anon, authenticated;
grant select, insert (post_id), delete on public.saved_posts to authenticated;
grant select, insert, delete on public.saved_posts to service_role;

create function public.can_save_post(p_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.can_see_post(p_id) and exists (select 1 from public.feed_posts p where p.id = p_id and not p.is_story and p.status = 'published');
$$;
revoke all on function public.can_save_post(uuid) from public, anon;
grant execute on function public.can_save_post(uuid) to authenticated;

create policy "My saved posts" on public.saved_posts for select to authenticated using (user_id = (select auth.uid()));
create policy "Save a post I may see" on public.saved_posts for insert to authenticated with check (user_id = (select auth.uid()) and public.can_save_post(post_id));
create policy "Take it out again" on public.saved_posts for delete to authenticated using (user_id = (select auth.uid()));
create trigger at_most before insert on public.saved_posts for each row execute function public.at_most('user_id', '300', '1000', 'saved_at');

-- The newest saved one first. Every post goes through feed_page, so one that is deleted or no longer for me is not in it.
create function public.saved_page(p_before timestamptz default null, p_limit integer default 10) returns table (saved_at timestamptz, post jsonb)
language sql stable security definer set search_path = '' as $$
  select s.saved_at, to_jsonb(f)
  from public.saved_posts s cross join lateral public.feed_page('public', null, null, 1, s.post_id) f
  where s.user_id = auth.uid() and (p_before is null or s.saved_at < p_before)
  order by s.saved_at desc
  limit least(greatest(coalesce(p_limit, 10), 1), 20);
$$;
revoke all on function public.saved_page(timestamptz, integer) from public, anon;
grant execute on function public.saved_page(timestamptz, integer) to authenticated;

-- ---------- bigger posts
alter table public.feed_posts drop constraint feed_posts_body_check;
alter table public.feed_posts add constraint feed_posts_body_check check (char_length(body) <= 20000);
alter table public.feed_posts drop constraint feed_posts_media_check;
alter table public.feed_posts add constraint feed_posts_media_check check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 30);
select pg_temp.change('public.create_feed_post', $x$> 2000 then raise exception 'Keep the post under 2000 characters'$x$, $x$> 20000 then raise exception 'Keep the post under 20,000 characters'$x$);
select pg_temp.change('public.edit_feed_post', $x$> 2000 then raise exception 'Keep the post under 2000 characters'$x$, $x$> 20000 then raise exception 'Keep the post under 20,000 characters'$x$);
select pg_temp.change('public.attach_feed_media', $x$between 1 and 10 then raise exception 'Add 1 to 10 files'$x$, $x$between 1 and 30 then raise exception 'Add 1 to 30 files'$x$);
-- as many videos as files. In a story: 90 seconds, and a little room because a video starts at a full picture
select pg_temp.change('public.attach_feed_media', $x$if videos > 3 then raise exception 'Up to 3 videos per post'; end if;$x$,
  $x$if videos > 0 and exists (select 1 from public.feed_posts where id = p_id and is_story) and exists (
    select 1 from jsonb_array_elements(p_media) x
    where greatest((select sum((y ->> 's')::numeric) from jsonb_array_elements(x -> 'parts') y), (select sum((y ->> 's')::numeric) from jsonb_array_elements(x -> 'hdParts') y)) > 95) then
    raise exception 'A video in a story can be 90 seconds long';
  end if;$x$);

-- 30 files with their copies, small pictures and parts
drop policy "Add files to my pending feed post" on storage.objects;
create policy "Add files to my pending feed post" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feed-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (public.unscanned_post((storage.foldername(name))[2]) or public.can_add_later(name))
    and public.feed_file_count((storage.foldername(name))[2]) < 600
  );
