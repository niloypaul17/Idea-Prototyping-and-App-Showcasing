-- Posts with an original stayed "being checked" since 20270110090000: the lock against changing a post during its check
-- (lock_scanned_post) also stopped the checker itself, which takes the originals off and puts them back when they are read.
-- Now its two functions, and nothing else, pass the lock: they set a mark for the moment of their own update. Both can only
-- be called with the server key; an author cannot set the mark, because the app can only call our own functions.

create or replace function public.lock_scanned_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.scan_tries > 0 and coalesce(current_setting('haatmilao.checker', true), '') <> 'on'
     and (new.media is distinct from old.media or new.extras is distinct from old.extras or new.body is distinct from old.body) then
    raise exception 'This post is already being checked';
  end if;
  return new;
end;
$$;

create or replace function public.hold_originals(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('haatmilao.checker', 'on', true);
  update public.feed_posts
  set media = (select jsonb_agg(x - 'hd' order by n) from jsonb_array_elements(media) with ordinality t(x, n))
  where id = p_id and status = 'pending' and jsonb_array_length(media) > 0;
  perform set_config('haatmilao.checker', '', true);
end;
$$;

create or replace function public.settle_originals(p_id uuid, p_media jsonb, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_reason is not null then
    update public.feed_posts set status = 'rejected', reject_reason = left(p_reason, 200) where id = p_id and status = 'published';
    return;
  end if;
  perform set_config('haatmilao.checker', 'on', true);
  update public.feed_posts f set media = p_media
  where f.id = p_id and f.status = 'published'
    -- the same files as before, only with their originals
    and f.media = (select jsonb_agg(x - 'hd' order by n) from jsonb_array_elements(p_media) with ordinality t(x, n));
  perform set_config('haatmilao.checker', '', true);
end;
$$;
revoke execute on function public.hold_originals, public.settle_originals, public.lock_scanned_post from public, anon, authenticated;
grant execute on function public.hold_originals, public.settle_originals to service_role;
