-- A block counts everywhere (found by the reviewer, 28 Dec): a person I blocked, or who blocked me, does not get into my event
-- by its code or a post, sees no card of it, sees and answers no ad of mine, and does not go on writing in the chat of an ad.
-- They are told only what anybody hears when the thing is over, never that there is a block.
create function pg_temp.change(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn::regproc);
begin
  if (length(d) - length(replace(d, p_old, ''))) <> length(p_old) then raise exception '% has changed, check this migration', p_fn; end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.change('public.enter_event', $x$if v.status <> 'planning' or$x$, $x$if public.is_blocked_between(v.created_by) or v.status <> 'planning' or$x$);
select pg_temp.change('public.tour_preview', $x$and auth.uid() is not null;$x$, $x$and auth.uid() is not null and (m.inside or not public.is_blocked_between(t.created_by));$x$);
select pg_temp.change('public.event_card', $x$v_mine := public.is_tour_member(t.id);$x$, $x$v_mine := public.is_tour_member(t.id);
    if not v_mine and public.is_blocked_between(t.created_by) then return closed; end if;$x$);
select pg_temp.change('public.event_card', $x$if l.id is null or not l.active or$x$, $x$if l.id is null or not l.active or public.is_blocked_between(l.poster_id) or$x$);
select pg_temp.change('public.apply_to_listing', $x$if l.id is null then raise$x$, $x$if l.id is null or public.is_blocked_between(l.poster_id) then raise$x$);
select pg_temp.change('public.send_listing_message', $x$if v_listing is null then raise$x$, $x$if public.is_blocked_between(v_other) then raise exception 'Chat not found'; end if;
  if v_listing is null then raise$x$);
select pg_temp.change('public.story_answers_of', $x$and p.author_id = auth.uid()$x$, $x$and p.author_id = auth.uid() and not public.is_blocked_between(s.user_id)$x$);

do $$
declare p record;
begin
  for p in select polname from pg_policy where polrelid = 'public.listings'::regclass and polcmd = 'r' loop
    execute format('alter policy %I on public.listings using (poster_id = (select auth.uid()) or (active and not public.is_blocked_between(poster_id)))', p.polname);
  end loop;
end $$;
