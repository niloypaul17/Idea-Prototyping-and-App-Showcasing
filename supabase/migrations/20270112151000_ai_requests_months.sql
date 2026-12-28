-- The log of AI calls grows with every question, so it lies in one part a month: old months can go in one step, and a search
-- looks only into the months it needs. The parts are in a schema that the app cannot reach; the rules stand on the table itself.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

alter table public.ai_requests rename to ai_requests_old;
create table public.ai_requests (
  like public.ai_requests_old including defaults including comments,
  primary key (id, created_at),
  foreign key (user_id) references public.profiles (id) on delete cascade
) partition by range (created_at);

create or replace function private.ai_requests_months() returns void language plpgsql security definer set search_path = '' as $$
declare m date;
begin
  for i in 0..2 loop
    m := (date_trunc('month', now()) + make_interval(months => i))::date;
    execute format('create table if not exists private.%I partition of public.ai_requests for values from (%L) to (%L)', 'ai_requests_' || to_char(m, 'YYYY_MM'), m::timestamptz, (m + interval '1 month')::timestamptz);
    execute format('alter table private.%I enable row level security', 'ai_requests_' || to_char(m, 'YYYY_MM'));
  end loop;
end $$;
revoke execute on function private.ai_requests_months() from public;
select private.ai_requests_months();
-- what fits no month still finds a place
create table private.ai_requests_rest partition of public.ai_requests default;
alter table private.ai_requests_rest enable row level security;

insert into public.ai_requests select * from public.ai_requests_old;
do $$ begin
  assert (select count(*) from public.ai_requests) = (select count(*) from public.ai_requests_old), 'rows are missing';
end $$;
drop table public.ai_requests_old;

create index ai_requests_user_idx on public.ai_requests (user_id, created_at desc);
create index ai_requests_hash_idx on public.ai_requests (input_hash) where ok;
alter table public.ai_requests enable row level security;
create policy "Users see their own AI requests" on public.ai_requests for select to authenticated using (user_id = (select auth.uid()));
create policy "Users log their own AI requests" on public.ai_requests for insert to authenticated with check (user_id = (select auth.uid()));
revoke all on public.ai_requests from anon, authenticated;
grant select, insert on public.ai_requests to authenticated;
grant select, insert on public.ai_requests to service_role;
create trigger ai_requests_mark before insert on public.ai_requests for each row execute function public.ai_requests_mark();
create trigger at_most before insert on public.ai_requests for each row execute function public.at_most('user_id', '300', '1500', 'created_at');
