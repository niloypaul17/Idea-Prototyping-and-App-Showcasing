-- Wakes the Edge Function "worker": at once when a job is added, and every minute when one is due (retries).
-- A problem here is only noted: it can never undo the comment or the join that made the notification.
-- (Skipped by scripts/sql-tests.mjs: the timer and the calls out only exist on Supabase.)
create extension if not exists pg_cron;
create extension if not exists pg_net;
create or replace function public.wake_worker() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://hgvqfpjllyqdpzcursum.supabase.co/functions/v1/worker', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', (select value from public.app_secrets where name = 'worker')));
exception when others then
  raise warning 'worker not woken: %', sqlerrm;
end $$;
select cron.schedule('worker', '* * * * *', $$select public.wake_worker() where exists
  (select 1 from public.jobs where dead_at is null and run_after <= now() and (leased_until is null or leased_until < now()))$$);
select cron.schedule('event-reminders', '*/5 * * * *', $$select public.event_reminders()$$);
-- the timer writes a line about every run; dead jobs nobody looked at go after 30 days
select cron.schedule('tidy', '40 21 * * *', $$delete from cron.job_run_details where end_time < now() - interval '2 days';
  delete from public.jobs where dead_at < now() - interval '30 days'; delete from public.event_reminded where at < now() - interval '30 days'$$);
