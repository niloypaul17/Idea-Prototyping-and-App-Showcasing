-- Words of a post on a background: one of our drawings, a plain colour or the author's own photo (owner, 2 Jan 2027).
-- Only the name is saved (extras.paper); the app draws it (src/lib/papers.ts). A name it does not know shows a normal post.
create or replace function public.clean_studio(p_extras jsonb, p_files integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.clean_studio_base(p_extras, p_files)
    || case when p_extras -> 'mute' = 'true'::jsonb then '{"mute": true}'::jsonb else '{}'::jsonb end
    || case when p_extras ->> 'fit' in ('fill', 'whole') then jsonb_build_object('fit', p_extras ->> 'fit') else '{}'::jsonb end
    || case when p_extras ->> 'paper' ~ '^([a-z]{3,12}|#[0-9a-f]{6})$' then jsonb_build_object('paper', p_extras ->> 'paper') else '{}'::jsonb end;
$$;
revoke execute on function public.clean_studio from public, anon, authenticated;

-- words on a story can be longer now that they can be all there is on it
create or replace function pg_temp.change(p_fn text, p_old text, p_new text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(p_fn::regproc);
begin
  if (length(d) - length(replace(d, p_old, ''))) <> length(p_old) then raise exception '% has changed, check this migration', p_fn; end if;
  execute replace(d, p_old, p_new);
end $f$;
select pg_temp.change('public.valid_overlays', $x$char_length(coalesce(o ->> 'v', '')) > 100$x$, $x$char_length(coalesce(o ->> 'v', '')) > (case when k = 'text' then 280 else 100 end)$x$);
