-- The AI stops no post and no story any more (owner, 28 Dec): what it marks goes up blurred, and people tap to see it.
-- extras.blur says why (lib/extras.ts, BLUR). Only the server key can set it; the lock on checked posts keeps the author from
-- taking it off.
create function public.blur_post(p_id uuid, p_why text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.feed_posts;
begin
  select * into v from public.feed_posts where id = p_id for update;
  if not found or v.status not in ('pending', 'published') or v.extras ? 'blur' then return; end if;
  perform set_config('haatmilao.checker', 'on', true);
  update public.feed_posts set extras = extras || jsonb_build_object('blur', left(p_why, 20)) where id = p_id;
  perform set_config('haatmilao.checker', '', true);
  -- it was up already, and only its original showed it: the author hears of it
  if v.status = 'published' then
    insert into public.notifications (user_id, kind, title, body, link, actor_id)
    values (v.author_id, 'post', case when v.is_story then 'Your story is blurred now' else 'Your post is blurred now' end, 'Others see it after a tap.', '/feed/' || p_id, null);
  end if;
end $$;
revoke all on function public.blur_post(uuid, text) from public, anon, authenticated;
grant execute on function public.blur_post(uuid, text) to service_role;
grant select (extras) on public.feed_posts to service_role; -- feed-scan: "is it blurred?"

create or replace function pg_temp.change(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn::regproc);
begin
  if (length(d) - length(replace(d, p_old, ''))) <> length(p_old) then raise exception '% has changed, check this migration', p_fn; end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.change('public.scan_answer', $x$'Haatmilao AI checked it.'$x$, $x$case when v.extras ? 'blur' then 'Others see it after a tap.' else 'Haatmilao AI checked it.' end$x$);
