-- A post or story is blurred only for nudity, for nothing else (owner, 29 Dec).
create or replace function pg_temp.change(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn::regproc);
begin
  if (length(d) - length(replace(d, p_old, ''))) <> length(p_old) then raise exception '% has changed, check this migration', p_fn; end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.change('public.blur_post', $x$if not found or $x$, $x$if not found or p_why is distinct from 'sexual' or $x$);

-- The AI could not read it after several tries: it goes up, but without the tick "AI checked".
create function public.publish_unread(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.publish_checked(p_id);
  perform set_config('haatmilao.checker', 'on', true);
  update public.feed_posts set extras = extras - 'checked' where id = p_id;
  perform set_config('haatmilao.checker', '', true);
end $$;
revoke all on function public.publish_unread(uuid) from public, anon, authenticated;
grant execute on function public.publish_unread(uuid) to service_role;

-- what was blurred for another reason is clear again
do $$ begin
  perform set_config('haatmilao.checker', 'on', true);
  update public.feed_posts set extras = extras - 'blur' - (case when extras ->> 'blur' = 'unchecked' then 'checked' else 'blur' end)
  where extras ? 'blur' and extras ->> 'blur' <> 'sexual';
  perform set_config('haatmilao.checker', '', true);
end $$;
