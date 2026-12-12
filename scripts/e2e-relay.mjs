// OUT OF DATE (12 Dec 2026): written for the credit era. Relay now needs a declared item with a photo,
// Trusted carriers (vouches) and a photo at every hand-over, and nothing is held or paid. The same flow is
// tested in tests/sql/relay_safety.test.sql and tests/sql/kudos_trust.test.sql. Rewrite before using.
// End-to-end test of the Relay Chain against the real Supabase project:
// relay post with a drop-off -> planner (relay-plan Edge Function) finds a 2-hop chain
// -> carriers say yes (credits held) -> 3 QR hand-overs -> each carrier paid -> done.
// Uses three demo users; the one with the most credits sends, the other two carry.
//
// It creates two short one-off trips for the carriers (deleted at the end), so it works at any
// time of day. Run: node scripts/e2e-relay.mjs
import { loadEnv, demoUser, must } from './lib/env.mjs'

const env = loadEnv()
const log = (step, detail = '') => console.log(`✔ ${step}${detail ? `: ${detail}` : ''}`)
const fail = (msg) => {
  console.error(`✘ ${msg}`)
  process.exit(1)
}

const mitu = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
const rafi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi Hasan' })
const arif = await demoUser(env, { email: 'arif.demo@haatmilao.test', name: 'Arif Chowdhury' })
const circleId = must(await mitu.client.rpc('join_circle', { p_code: 'AIUB26' }), 'join (Mitu)')
must(await rafi.client.rpc('join_circle', { p_code: 'AIUB26' }), 'join (Rafi)')
must(await arif.client.rpc('join_circle', { p_code: 'AIUB26' }), 'join (Arif)')

// a balance is private: each person reads their own through my_credits()
const creditsOf = async (u) => must(await u.client.rpc('my_credits'), 'credits')
// streak bonus credits paid during this run (helping on a streak day pays +1, see the streak migration)
const startedAt = new Date().toISOString()
const bonusOf = async (u) =>
  must(
    await u.client.from('credit_ledger').select('amount').in('kind', ['bonus_day', 'bonus_week']).gte('created_at', startedAt),
    'bonus',
  ).reduce((n, r) => n + r.amount, 0)
// Credits only move between these three, so whoever has the most sends this time and the other
// two carry. That keeps the test repeatable without topping anyone up.
const people = [mitu, rafi, arif]
for (const u of people) u.credits = await creditsOf(u)
people.sort((a, b) => b.credits - a.credits)
const [sender, c1, c2] = people
if (sender.credits < 2) fail('the demo users have fewer than 2 credits in total')
log('Signed in', `${sender.name} sends, ${c1.name} and ${c2.name} carry`)

// Kuril bus stop -> Banani (hand-over) -> Mohakhali
const kuril = { lat: 23.8196, lng: 90.4209 }
const banani = { lat: 23.794, lng: 90.4043 }
const mohakhali = { lat: 23.778, lng: 90.4054 }
const inMin = (m) => new Date(Date.now() + m * 60_000).toISOString()

const trips = []
const addTrip = async (who, from, fromLabel, to, toLabel, leavesIn, mode) => {
  const t = must(
    await who.client
      .from('trips')
      .insert({
        from_label: fromLabel,
        from_lat: from.lat,
        from_lng: from.lng,
        to_label: toLabel,
        to_lat: to.lat,
        to_lng: to.lng,
        mode,
        leaves_at: inMin(leavesIn),
        repeat_daily: false,
      })
      .select('id')
      .single(),
    'trip',
  )
  trips.push({ who, id: t.id })
}
await addTrip(c1, kuril, 'Kuril bus stop', banani, 'Banani 11', 5, 'bus')
await addTrip(c2, banani, 'Banani 11', mohakhali, 'Mohakhali', 25, 'rickshaw')
log('Carriers have trips', `${c1.name} Kuril → Banani at +5 min, ${c2.name} Banani → Mohakhali at +25 min`)

let postId
try {
  // 1. relay post + drop-off
  postId = must(
    await sender.client.rpc('create_post', {
      p_circle: circleId,
      p_type: 'ask',
      p_category: 'relay',
      p_title: 'E2E test: send my charger to Mohakhali',
      p_body: 'Automated test of the relay chain.',
      p_tags: ['relay', 'test'],
      p_urgency: 'normal',
      p_credits: 2,
      p_minutes: 30,
      p_place_label: 'Kuril bus stop',
      p_lat: kuril.lat,
      p_lng: kuril.lng,
    }),
    'create relay post',
  )
  must(
    await sender.client.rpc('set_relay_destination', {
      p_post: postId,
      p_label: 'Mohakhali',
      p_lat: mohakhali.lat,
      p_lng: mohakhali.lng,
    }),
    'drop-off',
  )
  log('Relay posted', `Kuril bus stop → Mohakhali, 2 credits (post ${postId})`)

  // 2. plan (preview), then confirm
  const call = async (confirm) => {
    const { data, error } = await sender.client.functions.invoke('relay-plan', {
      body: { post_id: postId, confirm },
    })
    if (error) fail(`relay-plan: ${error.context ? await error.context.text() : error.message}`)
    return data
  }
  const preview = await call(false)
  if (!preview.plan) fail(`no plan: ${preview.reason}`)
  const names = preview.plan.hops.map((h) => h.name).join(' → ')
  log('Planner found a chain', `${preview.plan.hops.length} hops: ${names}`)
  if (preview.plan.hops.length !== 2) fail('expected 2 hops')
  await call(true)
  log('Carriers asked, credits held')

  // 3. carriers say yes
  const hops = must(await sender.client.from('relay_hops').select('*').eq('post_id', postId).order('hop_no'), 'hops')
  const carrierOf = (n) => [c1, c2].find((u) => u.id === hops[n - 1].carrier_id)
  for (const h of hops) {
    const u = [c1, c2].find((x) => x.id === h.carrier_id)
    must(await u.client.rpc('accept_relay_hop', { p_hop: h.id }), `accept hop ${h.hop_no}`)
  }
  log('Both carriers said yes')

  // 4. hand-overs: sender -> carrier 1 -> carrier 2 -> sender
  const handover = async (giver, receiver, label) => {
    const code = must(await giver.client.rpc('relay_handover_code', { p_post: postId }), `code (${label})`)
    must(await receiver.client.rpc('relay_handover_confirm', { p_post: postId, p_code: code }), `scan (${label})`)
    log(`QR hand-over ${label}`)
  }
  await handover(sender, carrierOf(1), `${sender.name} → ${carrierOf(1).name}`)
  await handover(carrierOf(1), carrierOf(2), `${carrierOf(1).name} → ${carrierOf(2).name}`)
  await handover(carrierOf(2), sender, `${carrierOf(2).name} → ${sender.name}`)

  const post = must(await sender.client.from('posts').select('status').eq('id', postId).single(), 'post')
  if (post.status !== 'done') fail(`post is ${post.status}, expected done`)
  const [s, a, b] = [await creditsOf(sender), await creditsOf(c1), await creditsOf(c2)]
  const [bs, ba, bb] = [await bonusOf(sender), await bonusOf(c1), await bonusOf(c2)]
  if (s !== sender.credits - 2 + bs || a !== c1.credits + 1 + ba || b !== c2.credits + 1 + bb)
    fail(`credits wrong: before ${sender.credits}/${c1.credits}/${c2.credits}, after ${s}/${a}/${b}, streak bonus ${bs}/${ba}/${bb}`)
  log('Delivered and paid', `${sender.name} −2, ${c1.name} +1, ${c2.name} +1`)
} finally {
  for (const t of trips) await t.who.client.from('trips').delete().eq('id', t.id)
  // if the test stopped early, don't leave its post open in the demo circle
  if (postId) await sender.client.rpc('cancel_post', { p_post: postId })
  console.log('  (test trips removed)')
}
console.log('\nRelay Chain works end to end.')
