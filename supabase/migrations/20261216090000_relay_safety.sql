-- Relay Chain safety (Haatmilao v2, phase 1b): what is carried, who may carry it, proof at every
-- hand-over, and what happens when something goes wrong.
--
--   * The requester must describe the item, give a rough value (small cap) and add a photo.
--     Banned things (cash, phones, documents, medicine, jewellery, weapons...) are refused.
--   * Only Trusted people (trust_level 2) can be a carrier.
--   * Every hand-over needs a photo from the person receiving and an "item is OK / something is
--     wrong" answer. "Something is wrong" or a theft report FREEZES the relay and opens a dispute for
--     the admins. Nobody is paid while it is frozen.
--   * A report removes the holder's Trusted level (a strike) only until an admin decides. Admins can
--     dismiss it (strike cleared) or confirm it (strike stays, held credits go back, relay cancelled).
--   * Haatmilao cannot give stolen goods back. The app says so.

-- ---------- Item on the post ----------
alter table public.posts
  add column item_note text not null default '' check (char_length(item_note) <= 200),
  add column item_value integer check (item_value between 0 and 1500), -- taka, declared by the requester
  add column item_photo text,
  add column relay_frozen boolean not null default false;

-- Things Relay Chain never carries (English and Bangla). Also checked in the app (src/lib/relayItem.ts).
create function public.relay_item_banned(p_text text)
returns boolean language sql immutable set search_path = '' as $$
  select lower(coalesce(p_text, '')) ~
    '\m(cash|money|taka|bkash|nagad|phone|mobile|iphone|laptop|tablet|passport|nid|certificate|document|documents|cheque|card|medicine|medicines|pill|pills|gold|jewel|jewellery|jewelry|ring|necklace|knife|weapon|alcohol|drug|drugs|yaba)\M'
    or coalesce(p_text, '') ~ 'টাকা|ফোন|মোবাইল|পাসপোর্ট|ওষুধ|সোনা|গহনা|ল্যাপটপ|নগদ|কার্ড|অস্ত্র|মাদক';
$$;

create function public.declare_relay_item(p_post uuid, p_note text, p_value integer, p_photo text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Describe what you are sending'; end if;
  if public.relay_item_banned(p_note) then
    raise exception 'Relay Chain does not carry cash, phones, documents, medicine, jewellery or similar things';
  end if;
  if p_value is null or p_value < 0 or p_value > 1500 then
    raise exception 'Relay is for small things worth up to 1,500 taka';
  end if;
  if p_photo is null or p_photo not like p_post::text || '/%' then raise exception 'Add a photo of the item'; end if;
  update public.posts
    set item_note = left(trim(p_note), 200), item_value = p_value, item_photo = p_photo
    where id = p_post and author_id = auth.uid() and category = 'relay' and status = 'open';
  if not found then raise exception 'Only the person asking can describe the item of an open relay'; end if;
end;
$$;

-- A relay cannot be matched without a declared item (also covers the planner's store_relay_plan).
create function public.relay_item_required()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.category = 'relay' and new.status = 'matched' and old.status = 'open'
     and (new.item_note = '' or new.item_photo is null) then
    raise exception 'Describe the item and add its photo before planning the relay';
  end if;
  return new;
end;
$$;
create trigger relay_item_required before update of status on public.posts
  for each row execute function public.relay_item_required();

-- ---------- Only Trusted people carry ----------
create function public.relay_carrier_trusted()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.trust_level(new.carrier_id) < 2 then
    raise exception 'Only Trusted members can carry a relay';
  end if;
  return new;
end;
$$;
create trigger relay_carrier_trusted before insert on public.relay_hops
  for each row execute function public.relay_carrier_trusted();

-- The planner (service role) asks which of these people may carry.
create function public.trusted_among(p_ids uuid[], p_min integer default 2)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select u from unnest(p_ids) as u where public.trust_level(u) >= p_min;
$$;
revoke execute on function public.trusted_among(uuid[], integer) from public, anon, authenticated;
grant execute on function public.trusted_among(uuid[], integer) to service_role;

-- ---------- Proof photos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('relay-photos', 'relay-photos', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Relay parties upload relay photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'relay-photos'
    and public.is_relay_party(((storage.foldername(name))[1])::uuid)
  );
create policy "Relay parties and admins view relay photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'relay-photos'
    and (public.is_relay_party(((storage.foldername(name))[1])::uuid) or public.is_app_admin())
  );

create table public.relay_handovers (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  hop_from integer not null,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  photo_path text not null,
  condition_ok boolean not null,
  created_at timestamptz not null default now()
);
alter table public.relay_handovers enable row level security;
create policy "Relay parties see the hand-over proof" on public.relay_handovers
  for select to authenticated using (public.is_relay_party(post_id) or public.is_app_admin());
grant select on public.relay_handovers to authenticated;

-- ---------- Disputes ----------
create table public.relay_disputes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  suspect_id uuid references public.profiles (id) on delete set null,
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'dismissed', 'confirmed')),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz
);
alter table public.relay_disputes enable row level security;
-- no policies: only the functions below

alter table public.trust_strikes add column dispute_id uuid references public.relay_disputes (id) on delete cascade;

-- Shared by "something is wrong" and "report theft": freeze, record, and hold the holder's level.
create function public.open_relay_dispute(p_post uuid, p_reporter uuid, p_suspect uuid, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  update public.posts set relay_frozen = true where id = p_post;
  insert into public.relay_disputes (post_id, reporter_id, suspect_id, note)
  values (p_post, p_reporter, p_suspect, left(coalesce(p_note, ''), 500))
  returning id into v_id;
  if p_suspect is not null then
    insert into public.trust_strikes (user_id, reason, dispute_id)
    values (p_suspect, 'Under review: relay dispute', v_id);
  end if;
  return v_id;
end;
$$;
revoke execute on function public.open_relay_dispute(uuid, uuid, uuid, text) from public, anon, authenticated;

create function public.report_theft(p_post uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  v_holder uuid;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null or v.category <> 'relay' or not public.is_relay_party(p_post) then
    raise exception 'Relay not found';
  end if;
  if v.status <> 'matched' then raise exception 'You can report only a relay that is on its way'; end if;
  if v.relay_frozen then raise exception 'This relay is already frozen. The admins are looking at it'; end if;
  -- a few reports a week per person, so the button can't be used to knock others out
  if (select count(*) from public.relay_disputes
      where reporter_id = auth.uid() and created_at > now() - interval '7 days') >= 3 then
    raise exception 'You have sent several reports this week. Please wait for the admins';
  end if;
  -- the holder is whoever the item was last handed to
  select carrier_id into v_holder from public.relay_hops where post_id = p_post and status = 'carrying';
  if v_holder is not distinct from auth.uid() or v_holder is null then v_holder := null; end if;
  perform public.open_relay_dispute(p_post, auth.uid(), v_holder, p_note);
end;
$$;

-- ---------- Frozen relays stop handing over ----------
create or replace function public.relay_next_handover(p_post uuid, out giver uuid, out receiver uuid, out hop_from integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.posts;
  k integer;
  n integer;
begin
  select * into v from public.posts where id = p_post;
  select count(*) into n from public.relay_hops where post_id = p_post;
  if v.id is null or v.status <> 'matched' or v.relay_frozen or n = 0 then return; end if;
  select hop_no into k from public.relay_hops where post_id = p_post and status = 'carrying';
  if k is null then
    -- nothing picked up yet: requester -> carrier 1, once every carrier has said yes
    if exists (select 1 from public.relay_hops where post_id = p_post and status = 'asked') then return; end if;
    if exists (select 1 from public.relay_hops where post_id = p_post and status = 'delivered') then return; end if;
    giver := v.author_id;
    select carrier_id into receiver from public.relay_hops where post_id = p_post and hop_no = 1;
    hop_from := 0;
  else
    select carrier_id into giver from public.relay_hops where post_id = p_post and hop_no = k;
    if k = n then
      receiver := v.author_id; -- last hand-over: back to the requester at the drop-off
    else
      select carrier_id into receiver from public.relay_hops where post_id = p_post and hop_no = k + 1;
    end if;
    hop_from := k;
  end if;
end;
$$;

-- ---------- Hand-over with proof ----------
-- Same as before, plus: a photo from the receiver is required, and "something is wrong" freezes the
-- relay instead of paying. (The credit lines are unchanged; phase 2 replaces them.)
drop function public.relay_handover_confirm(uuid, text);
create function public.relay_handover_confirm(
  p_post uuid, p_code text, p_ok boolean default true, p_photo text default null
) returns text language plpgsql security definer set search_path = '' as $$
declare
  nx record;
  c public.relay_codes;
  n integer;
  hp public.relay_hops;
begin
  perform 1 from public.posts where id = p_post for update;
  select * into nx from public.relay_next_handover(p_post);
  if nx.receiver is null or nx.receiver is distinct from auth.uid() then
    raise exception 'It''s not your turn to receive';
  end if;
  select * into c from public.relay_codes where post_id = p_post;
  if c.post_id is null or c.expires_at < now() or c.holder_id is distinct from nx.giver then
    raise exception 'This code has expired. Ask for a new one';
  end if;
  if c.code <> trim(p_code) then raise exception 'That code doesn''t match'; end if;
  if p_photo is null or p_photo not like p_post::text || '/%' then
    raise exception 'Take a photo of the item first';
  end if;
  delete from public.relay_codes where post_id = p_post;
  insert into public.relay_handovers (post_id, hop_from, receiver_id, photo_path, condition_ok)
  values (p_post, nx.hop_from, auth.uid(), p_photo, coalesce(p_ok, true));

  if not coalesce(p_ok, true) then
    perform public.open_relay_dispute(p_post, auth.uid(), nx.giver, 'The receiver said something is wrong with the item');
    return 'frozen';
  end if;

  select count(*) into n from public.relay_hops where post_id = p_post;
  if nx.hop_from > 0 then
    update public.relay_hops set status = 'delivered', delivered_at = now()
      where post_id = p_post and hop_no = nx.hop_from
      returning * into hp;
    update public.profiles
      set credits = credits + hp.credits, helps_given = helps_given + 1
      where id = hp.carrier_id;
    insert into public.credit_ledger (user_id, post_id, amount, kind, note)
    values (hp.carrier_id, p_post, hp.credits, 'earn', 'Earned carrying a relay hop');
  end if;
  if nx.hop_from < n then
    update public.relay_hops set status = 'carrying', picked_at = now()
      where post_id = p_post and hop_no = nx.hop_from + 1;
  else
    update public.posts set status = 'done', done_at = now() where id = p_post;
  end if;
  return 'ok';
end;
$$;

-- ---------- Admins decide ----------
create function public.admin_relay_disputes()
returns table (
  id uuid, post_id uuid, title text, item_note text, item_photo text, reporter_name text,
  suspect_id uuid, suspect_name text, note text, status text, created_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_app_admin() then raise exception 'Only an admin can do this'; end if;
  return query
    select d.id, d.post_id, p.title, p.item_note, p.item_photo, pr.full_name,
           d.suspect_id, ps.full_name, d.note, d.status, d.created_at
    from public.relay_disputes d
    join public.posts p on p.id = d.post_id
    left join public.profiles pr on pr.id = d.reporter_id
    left join public.profiles ps on ps.id = d.suspect_id
    order by (d.status = 'open') desc, d.created_at desc
    limit 50;
end;
$$;

-- dismiss: the relay continues and the strike goes away.
-- confirm: the strike stays, the relay is cancelled, and the credits not yet paid go back.
create function public.admin_resolve_dispute(p_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  d public.relay_disputes;
  v public.posts;
  v_paid integer;
begin
  if not public.is_app_admin() then raise exception 'Only an admin can do this'; end if;
  if p_action not in ('dismiss', 'confirm') then raise exception 'Unknown action'; end if;
  select * into d from public.relay_disputes where id = p_id for update;
  if d.id is null or d.status <> 'open' then raise exception 'This dispute is already decided'; end if;
  select * into v from public.posts where id = d.post_id for update;

  if p_action = 'dismiss' then
    update public.trust_strikes set cleared = true where dispute_id = d.id;
    update public.posts set relay_frozen = false where id = d.post_id;
    update public.relay_disputes set status = 'dismissed', decided_by = auth.uid(), decided_at = now() where id = d.id;
  else
    select coalesce(sum(credits), 0) into v_paid from public.relay_hops
      where post_id = d.post_id and status = 'delivered';
    if v.credits - v_paid > 0 then
      update public.profiles set credits = credits + (v.credits - v_paid) where id = v.author_id;
      insert into public.credit_ledger (user_id, post_id, amount, kind, note)
      values (v.author_id, v.id, v.credits - v_paid, 'refund', 'Relay cancelled after a confirmed dispute');
    end if;
    update public.posts set status = 'cancelled' where id = d.post_id;
    update public.relay_disputes set status = 'confirmed', decided_by = auth.uid(), decided_at = now() where id = d.id;
  end if;
end;
$$;

-- ---------- Who may call what ----------
revoke execute on function public.relay_item_banned(text) from public, anon;
revoke execute on function public.declare_relay_item(uuid, text, integer, text) from public, anon;
revoke execute on function public.report_theft(uuid, text) from public, anon;
revoke execute on function public.relay_next_handover(uuid) from public, anon;
revoke execute on function public.relay_handover_confirm(uuid, text, boolean, text) from public, anon;
revoke execute on function public.admin_relay_disputes() from public, anon;
revoke execute on function public.admin_resolve_dispute(uuid, text) from public, anon;
grant execute on function public.relay_item_banned(text) to authenticated;
grant execute on function public.declare_relay_item(uuid, text, integer, text) to authenticated;
grant execute on function public.report_theft(uuid, text) to authenticated;
grant execute on function public.relay_next_handover(uuid) to authenticated;
grant execute on function public.relay_handover_confirm(uuid, text, boolean, text) to authenticated;
grant execute on function public.admin_relay_disputes() to authenticated;
grant execute on function public.admin_resolve_dispute(uuid, text) to authenticated;
