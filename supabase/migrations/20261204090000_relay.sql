-- Relay Chain: an item travels from pickup to drop-off, handed from commuter to commuter.
--
-- A relay is a post with category 'relay' plus a drop-off point. The relay-plan Edge Function
-- reads the circle's trips (server side, so they stay private), plans the chain with
-- supabase/functions/_shared/relay.ts and stores it with store_relay_plan. Credits are held in
-- escrow when the chain is stored, and each carrier is paid their share at their QR hand-over.
--
-- Hand-overs: 1) requester -> carrier 1, 2) carrier 1 -> carrier 2, ..., last) last carrier ->
-- requester at the drop-off. The person handing over shows a QR code; the person receiving scans it.

-- ---------- Drop-off point on the post ----------
alter table public.posts
  add column dest_label text not null default '' check (char_length(dest_label) <= 80),
  add column dest_lat double precision,
  add column dest_lng double precision;

alter table public.posts drop constraint posts_matched_via_check;
alter table public.posts add constraint posts_matched_via_check
  check (matched_via in ('on_the_way', 'nearby', 'browse', 'suggested', 'relay'));

-- ---------- Tables ----------
create table public.relay_hops (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  hop_no integer not null check (hop_no between 1 and 3),
  carrier_id uuid not null references public.profiles (id) on delete cascade,
  pickup_label text not null default '',
  pickup_lat double precision not null,
  pickup_lng double precision not null,
  drop_label text not null default '',
  drop_lat double precision not null,
  drop_lng double precision not null,
  pickup_at timestamptz not null, -- planned time the carrier passes the pickup point
  drop_at timestamptz not null, -- planned time they reach the hand-over point
  credits integer not null default 0 check (credits >= 0), -- this carrier's share
  status text not null default 'asked'
    check (status in ('asked', 'accepted', 'carrying', 'delivered')),
  picked_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  unique (post_id, hop_no)
);
create index relay_hops_carrier on public.relay_hops (carrier_id, status);

-- People who said no to a relay: the next plan for that post leaves them out.
create table public.relay_declines (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);

-- The current hand-over code (shown as a QR by whoever holds the item). Read only through functions.
create table public.relay_codes (
  post_id uuid primary key references public.posts (id) on delete cascade,
  code text not null,
  holder_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null
);

-- ---------- Who is part of a relay? ----------
create function public.is_relay_party(p_post uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts where id = p_post and author_id = auth.uid())
      or exists (select 1 from public.relay_hops where post_id = p_post and carrier_id = auth.uid());
$$;

alter table public.relay_hops enable row level security;
alter table public.relay_declines enable row level security;
alter table public.relay_codes enable row level security;

create policy "Relay parties see the chain" on public.relay_hops
  for select to authenticated using (public.is_relay_party(post_id));
-- relay_declines and relay_codes: no policies, so only the functions below can touch them.

-- Carriers may read the exact pickup spot of a relay they are part of.
create policy "Relay carriers see the exact pickup" on public.post_locations
  for select to authenticated using (public.is_relay_party(post_id));

-- ---------- Drop-off ----------
create function public.set_relay_destination(
  p_post uuid, p_label text, p_lat double precision, p_lng double precision
) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.posts
    set dest_label = left(coalesce(trim(p_label), ''), 80), dest_lat = p_lat, dest_lng = p_lng
    where id = p_post and author_id = auth.uid() and category = 'relay' and status = 'open';
  if not found then raise exception 'Only the person asking can set the drop-off of an open relay'; end if;
end;
$$;

-- ---------- Store a plan (called only by the relay-plan Edge Function, with the service key) ----------
-- p_hops: [{carrier_id, pickup_label, pickup_lat, pickup_lng, drop_label, drop_lat, drop_lng,
--           pickup_at, drop_at}, ...] in order.
create function public.store_relay_plan(p_post uuid, p_hops jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.posts;
  n integer := jsonb_array_length(p_hops);
  v_balance integer;
  i integer;
  h jsonb;
  share integer;
begin
  select * into v from public.posts where id = p_post for update;
  if v.id is null or v.category <> 'relay' or v.status <> 'open' then
    raise exception 'This relay can''t be planned now';
  end if;
  if n < 1 or n > 3 then raise exception 'A relay has 1 to 3 hops'; end if;
  if v.credits < n then
    raise exception 'This chain has % carriers: offer at least % credits so each one earns', n, n;
  end if;
  select credits into v_balance from public.profiles where id = v.author_id for update;
  if v_balance < v.credits then
    raise exception 'You need % credits for this relay. Help someone to earn more.', v.credits;
  end if;

  update public.profiles set credits = credits - v.credits where id = v.author_id;
  insert into public.credit_ledger (user_id, post_id, amount, kind, note)
  values (v.author_id, v.id, -v.credits, 'hold', 'Held until the relay is delivered');

  delete from public.relay_hops where post_id = p_post;
  for i in 0 .. n - 1 loop
    h := p_hops -> i;
    -- split the credits; the first hops get the remainder
    share := v.credits / n + case when i < v.credits % n then 1 else 0 end;
    insert into public.relay_hops (
      post_id, hop_no, carrier_id, pickup_label, pickup_lat, pickup_lng,
      drop_label, drop_lat, drop_lng, pickup_at, drop_at, credits
    ) values (
      p_post, i + 1, (h ->> 'carrier_id')::uuid, left(h ->> 'pickup_label', 80),
      (h ->> 'pickup_lat')::double precision, (h ->> 'pickup_lng')::double precision,
      left(h ->> 'drop_label', 80),
      (h ->> 'drop_lat')::double precision, (h ->> 'drop_lng')::double precision,
      (h ->> 'pickup_at')::timestamptz, (h ->> 'drop_at')::timestamptz, share
    );
  end loop;

  update public.posts
    set status = 'matched', matched_via = 'relay', requester_id = v.author_id, matched_at = now()
    where id = p_post;
end;
$$;

-- ---------- Carriers answer ----------
create function public.accept_relay_hop(p_hop uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.relay_hops set status = 'accepted'
    where id = p_hop and carrier_id = auth.uid() and status = 'asked';
  if not found then raise exception 'This hop is no longer waiting for you'; end if;
end;
$$;

-- Saying no cancels the whole plan before anything moved: credits go back, the post opens again,
-- and the next plan leaves this person out.
create function public.decline_relay_hop(p_hop uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  hp public.relay_hops;
  v public.posts;
begin
  select * into hp from public.relay_hops where id = p_hop and carrier_id = auth.uid();
  if hp.id is null then raise exception 'Hop not found'; end if;
  select * into v from public.posts where id = hp.post_id for update;
  if exists (select 1 from public.relay_hops where post_id = v.id and status in ('carrying', 'delivered')) then
    raise exception 'The item is already moving; ask the person holding it what to do';
  end if;

  insert into public.relay_declines (post_id, user_id) values (v.id, auth.uid()) on conflict do nothing;
  delete from public.relay_hops where post_id = v.id;
  delete from public.relay_codes where post_id = v.id;
  update public.profiles set credits = credits + v.credits where id = v.author_id;
  insert into public.credit_ledger (user_id, post_id, amount, kind, note)
  values (v.author_id, v.id, v.credits, 'refund', 'Returned: a carrier said no, plan again');
  update public.posts
    set status = 'open', matched_via = null, matched_at = null, requester_id = v.author_id
    where id = v.id;
end;
$$;

-- ---------- Hand-overs ----------
-- Who must hand over next, and who must receive. Returns nulls when nothing is due.
create function public.relay_next_handover(p_post uuid, out giver uuid, out receiver uuid, out hop_from integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.posts;
  k integer;
  n integer;
begin
  select * into v from public.posts where id = p_post;
  select count(*) into n from public.relay_hops where post_id = p_post;
  if v.id is null or v.status <> 'matched' or n = 0 then return; end if;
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

-- The person holding the item gets a fresh 6-digit code to show as a QR (valid 10 minutes).
create function public.relay_handover_code(p_post uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  nx record;
  v_code text;
begin
  select * into nx from public.relay_next_handover(p_post);
  if nx.giver is null or nx.giver is distinct from auth.uid() then
    raise exception 'It''s not your turn to hand over';
  end if;
  v_code := lpad(floor(random() * 1000000)::integer::text, 6, '0');
  insert into public.relay_codes (post_id, code, holder_id, expires_at)
  values (p_post, v_code, auth.uid(), now() + interval '10 minutes')
  on conflict (post_id) do update
    set code = excluded.code, holder_id = excluded.holder_id, expires_at = excluded.expires_at;
  return v_code;
end;
$$;

-- The person receiving scans the code. That hop is delivered (its carrier is paid), the next one
-- starts, and when the requester receives it the relay is done.
create function public.relay_handover_confirm(p_post uuid, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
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
  delete from public.relay_codes where post_id = p_post;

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
end;
$$;

-- Hops waiting for me (shown on My way and Nearby).
create function public.my_relay_hops()
returns table (
  hop_id uuid, post_id uuid, hop_no integer, hops integer, title text, status text,
  pickup_label text, drop_label text, pickup_at timestamptz, credits integer
) language sql stable security definer set search_path = '' as $$
  select h.id, h.post_id, h.hop_no,
         (select count(*)::integer from public.relay_hops x where x.post_id = h.post_id),
         p.title, h.status, h.pickup_label, h.drop_label, h.pickup_at, h.credits
  from public.relay_hops h join public.posts p on p.id = h.post_id
  where h.carrier_id = auth.uid() and h.status in ('asked', 'accepted', 'carrying')
  order by h.pickup_at;
$$;

grant execute on function public.set_relay_destination(uuid, text, double precision, double precision) to authenticated;
grant execute on function public.accept_relay_hop(uuid) to authenticated;
grant execute on function public.decline_relay_hop(uuid) to authenticated;
grant execute on function public.relay_next_handover(uuid) to authenticated;
grant execute on function public.relay_handover_code(uuid) to authenticated;
grant execute on function public.relay_handover_confirm(uuid, text) to authenticated;
grant execute on function public.my_relay_hops() to authenticated;
-- Only the Edge Function (service role) may store a plan: the plan must come from the planner.
revoke execute on function public.store_relay_plan(uuid, jsonb) from public, anon, authenticated;

-- Live updates for the relay screen
alter publication supabase_realtime add table public.relay_hops;
