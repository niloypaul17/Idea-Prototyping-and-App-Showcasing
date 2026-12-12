// relay-plan: plans a Relay Chain for one relay post, and (with confirm) asks the carriers.
//
// Why on the server: the planner needs everyone's saved trips, which are private. This function
// reads them with the service key, runs the planner (../_shared/relay.ts, unit-tested), and sends
// back only first names, hand-over place names and times. Hand-over points are blurred to ~200 m.
//
// POST { post_id, confirm?: boolean }
//   confirm false/absent -> { plan } preview (nothing is stored, nobody is asked)
//   confirm true         -> plans again and stores it (credits held, carriers asked)

import { createClient } from 'npm:@supabase/supabase-js@2'
import { planRelay, type TripIn } from '../_shared/relay.ts'
import { APP_ORIGIN, withCors } from '../_shared/cors.ts'

const cors = {
  'Access-Control-Allow-Origin': APP_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const SPEED: Record<string, number> = { walk: 80, rickshaw: 150, bike: 250, bus: 300, car: 400 }
const DHAKA_OFFSET_MIN = 6 * 60 // Bangladesh is UTC+6 all year
const minutesInDhaka = (d: Date) => (d.getUTCHours() * 60 + d.getUTCMinutes() + DHAKA_OFFSET_MIN) % 1440
const cell = 0.002 // about 200 m
const blur = (x: number) => Math.floor(x / cell) * cell + cell / 2

// withCors: browsers may call this only from the app itself (../_shared/cors.ts)
Deno.serve(withCors(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  // who is asking (their own token), and a service client for the private trips
  const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: auth } = await user.auth.getUser()
  if (!auth.user) return json({ error: 'Please sign in first' }, 401)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  let body: { post_id?: string; confirm?: boolean }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  if (!body.post_id) return json({ error: 'post_id is missing' }, 400)

  const { data: post, error: postError } = await admin.from('posts').select('*').eq('id', body.post_id).single()
  if (postError && postError.code !== 'PGRST116') {
    // a real database problem (not just "no such row"): log it on the server, show a plain message
    console.error('relay-plan: reading the post failed:', postError.message)
    return json({ error: 'Planning is not available right now. Try again.' }, 500)
  }
  if (!post || post.author_id !== auth.user.id) return json({ error: 'Relay not found' }, 404)
  if (post.category !== 'relay' || post.status !== 'open')
    return json({ error: 'Only an open relay can be planned' }, 400)
  // the exact pickup and drop-off live in the vault (post_locations), never on the post itself
  const { data: loc } = await admin
    .from('post_locations')
    .select('lat, lng, dest_lat, dest_lng')
    .eq('post_id', post.id)
    .single()
  if (!loc) return json({ error: 'Pickup spot missing' }, 400)
  if (loc.dest_lat == null || loc.dest_lng == null)
    return json({ error: 'Choose the drop-off first' }, 400)

  // circle members' trips today (daily routes, or one-off trips in the next 12 hours)
  const [{ data: members }, { data: declines }] = await Promise.all([
    admin.from('circle_members').select('user_id').eq('circle_id', post.circle_id),
    admin.from('relay_declines').select('user_id').eq('post_id', post.id),
  ])
  const skip = new Set([post.author_id, ...(declines ?? []).map((d) => d.user_id)])
  const candidates = (members ?? []).map((m) => m.user_id).filter((id) => !skip.has(id))
  // only Trusted members may carry an item (the database also refuses anyone else)
  const { data: trusted } = candidates.length
    ? await admin.rpc('trusted_among', { p_ids: candidates, p_min: 2 })
    : { data: [] as string[] }
  const ids = (trusted ?? []) as string[]
  if (ids.length === 0)
    return json({
      plan: null,
      reason: 'Nobody Trusted has a saved route in this circle yet. Trusted members have helped several times with good ratings, or an admin vouched for them.',
    })

  const now = new Date()
  const soon = new Date(now.getTime() + 12 * 3600_000).toISOString()
  const [{ data: trips }, { data: people }] = await Promise.all([
    admin
      .from('trips')
      .select('*')
      .in('user_id', ids)
      .eq('active', true)
      .or(`repeat_daily.eq.true,and(leaves_at.gte.${new Date(now.getTime() - 3 * 3600_000).toISOString()},leaves_at.lte.${soon})`),
    admin.from('profiles').select('id, full_name').in('id', ids),
  ])
  const firstName = new Map((people ?? []).map((p) => [p.id, (p.full_name || 'Member').split(' ')[0]]))

  const input: TripIn[] = (trips ?? []).map((t) => ({
    id: t.id,
    userId: t.user_id,
    name: firstName.get(t.user_id) ?? 'Member',
    from: { lat: t.from_lat, lng: t.from_lng },
    to: { lat: t.to_lat, lng: t.to_lng },
    fromLabel: t.from_label || 'their start',
    toLabel: t.to_label || 'their stop',
    departMin: minutesInDhaka(new Date(t.leaves_at)),
    speed: SPEED[t.mode] ?? 150,
  }))

  const nowMin = minutesInDhaka(now)
  const plan = planRelay({ lat: loc.lat, lng: loc.lng }, { lat: loc.dest_lat, lng: loc.dest_lng }, input, {
    nowMin,
    startLabel: post.place_label || 'Pickup',
    endLabel: post.dest_label || 'Drop-off',
  })
  if (!plan)
    return json({
      plan: null,
      reason: 'No chain of up to 3 people fits right now. Try later, or when more routes are saved.',
    })

  // minutes after midnight (Dhaka) -> a real time today
  const at = (m: number) => new Date(now.getTime() + (m - nowMin) * 60_000).toISOString()
  const hops = plan.hops.map((h, i) => ({
    carrier_id: h.userId,
    name: h.name,
    pickup_label: h.pickupLabel,
    // every point stored on a hop is blurred to ~200 m: a carrier never learns an exact address
    // (the exact pickup and drop-off stay in the vault until the requester shares them)
    pickup_lat: blur(h.pickup.lat),
    pickup_lng: blur(h.pickup.lng),
    drop_label: h.dropLabel,
    drop_lat: blur(h.drop.lat),
    drop_lng: blur(h.drop.lng),
    pickup_at: at(h.pickupMin),
    drop_at: at(h.dropMin),
  }))

  if (body.confirm) {
    const { error } = await admin.rpc('store_relay_plan', { p_post: post.id, p_hops: hops })
    if (error) return json({ error: error.message }, 400)
  }
  return json({ plan: { hops, arrive_at: at(plan.arriveMin) }, stored: !!body.confirm })
}))
