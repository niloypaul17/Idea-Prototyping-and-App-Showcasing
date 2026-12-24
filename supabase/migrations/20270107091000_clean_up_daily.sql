-- Once a day, at a quiet hour (03:17 in Bangladesh), the database calls the Edge Function "clean-up".
-- pg_cron and pg_net are part of every Supabase project and cost nothing.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('clean-up', '17 21 * * *',
  $$select net.http_post(url := 'https://hgvqfpjllyqdpzcursum.supabase.co/functions/v1/clean-up', body := '{}'::jsonb)$$);
