-- The timers of the migration before. (Skipped by scripts/sql-tests.mjs: they only exist on Supabase.)
create extension if not exists pg_cron;
select cron.schedule('file-checks', '* * * * *', $$select public.queue_file_checks()$$);
select cron.schedule('storage-watch', '7 * * * *', $$select public.storage_watch()$$);
