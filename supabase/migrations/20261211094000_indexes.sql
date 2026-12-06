-- Speed: every foreign key in the public schema gets an index if no index starts with its column
-- (joins, cascading deletes and "my rows" queries stay fast as the tables grow), plus a few indexes
-- for the screens that are opened most.

do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, a.attname as col, c.conrelid as relid, c.conkey[1] as attnum
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and cardinality(c.conkey) = 1
      and c.connamespace = 'public'::regnamespace
  loop
    if not exists (
      select 1 from pg_index i where i.indrelid = r.relid and i.indkey[0] = r.attnum
    ) then
      execute format('create index if not exists %I on %s (%I)',
                     left(replace(r.tbl::text, 'public.', '') || '_' || r.col || '_fk', 63), r.tbl, r.col);
    end if;
  end loop;
end;
$$;

-- the opportunities list (newest first, by kind) and "my listings"
create index if not exists listings_poster_created on public.listings (poster_id, created_at desc);
-- unread notifications badge
create index if not exists notifications_unread on public.notifications (user_id) where read_at is null;
-- open posts in a circle, newest first (Home)
create index if not exists posts_circle_open_created on public.posts (circle_id, created_at desc) where status = 'open';

analyze;
