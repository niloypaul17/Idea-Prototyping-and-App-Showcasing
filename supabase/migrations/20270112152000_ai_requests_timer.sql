-- Every night: the parts for this and the next two months are there.
create extension if not exists pg_cron;
select cron.schedule('ai-requests-months', '50 21 * * *', 'select private.ai_requests_months()');
