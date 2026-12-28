-- The same thing cannot be posted twice: the app sends a key with what it creates (header x-client-key), the row keeps it,
-- and a second row with the same key is refused. After a lost answer the app asks already_made() for the first one.

create or replace function public.client_key() returns uuid language sql stable set search_path = '' as $$
  select case when k ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then k::uuid end
  from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json ->> 'x-client-key' as k) x
$$;

do $$
declare t text; who text;
begin
  for t, who in values ('feed_posts', 'author_id'), ('posts', 'author_id'), ('listings', 'poster_id'), ('tours', 'created_by'), ('circles', 'created_by') loop
    execute format('alter table public.%I add column client_key uuid', t);
    execute format('alter table public.%I alter column client_key set default public.client_key()', t);
    execute format('create unique index %I on public.%I (%I, client_key) where client_key is not null', t || '_once', t, who);
  end loop;
end $$;

-- only my own rows
create or replace function public.already_made(p_key uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.feed_posts where author_id = (select auth.uid()) and client_key = p_key
  union all select id from public.posts where author_id = (select auth.uid()) and client_key = p_key
  union all select id from public.listings where poster_id = (select auth.uid()) and client_key = p_key
  union all select id from public.tours where created_by = (select auth.uid()) and client_key = p_key
  union all select id from public.circles where created_by = (select auth.uid()) and client_key = p_key
  limit 1
$$;
revoke execute on function public.already_made(uuid) from public, anon;
grant execute on function public.already_made(uuid) to authenticated;
