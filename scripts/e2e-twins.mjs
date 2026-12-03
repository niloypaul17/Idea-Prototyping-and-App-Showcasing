// End-to-end test of Route Twins against the real project, with temporary trips:
// three people take Kuril -> Kuratoli around 5:30 PM every day; Mitu asks for women only.
// Rafi (a man) must NOT see Mitu's women-only trip; Mitu sees Nusrat (a woman) but not Rafi;
// a trip on another route or 2 hours later is not a twin. Then Mitu asks Nusrat, Nusrat accepts.
// A twin request outside a real match is refused. Test trips are deleted at the end.
// Run: node scripts/e2e-twins.mjs
import { loadEnv, demoUser, must } from './lib/env.mjs'

const env = loadEnv()
const log = (step, detail = '') => console.log(`✔ ${step}${detail ? `: ${detail}` : ''}`)
const fail = (msg) => {
  console.error(`✘ ${msg}`)
  process.exitCode = 1
  throw new Error(msg)
}

const mitu = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
const nusrat = await demoUser(env, { email: 'nusrat.demo@haatmilao.test', name: 'Nusrat Jahan' })
const rafi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi Hasan' })
const arif = await demoUser(env, { email: 'arif.demo@haatmilao.test', name: 'Arif Chowdhury' })
for (const u of [mitu, nusrat, rafi, arif]) must(await u.client.rpc('join_circle', { p_code: 'AIUB26' }), 'circle')

// gender is self-declared and private; only used for women-only matching
must(await mitu.client.from('private_details').upsert({ user_id: mitu.id, gender: 'female' }), 'mitu gender')
must(await nusrat.client.from('private_details').upsert({ user_id: nusrat.id, gender: 'female' }), 'nusrat gender')
must(await rafi.client.from('private_details').upsert({ user_id: rafi.id, gender: 'male' }), 'rafi gender')

// today at hh:mm in Dhaka (UTC+6)
const at = (h, m) => {
  const d = new Date()
  d.setUTCHours(h - 6, m, 0, 0)
  return d.toISOString()
}
const trip = (who, o) =>
  who.client
    .from('trips')
    .insert({
      from_label: 'Kuril bus stop', from_lat: 23.8205, from_lng: 90.421,
      to_label: 'AIUB gate', to_lat: 23.824, to_lng: 90.43,
      mode: 'walk', repeat_daily: true, twins: true, ...o,
    })
    .select('id')
    .single()

const made = []
const keep = (r, what) => (made.push({ who: r.who, id: must(r.res, what).id }), made.at(-1).id)
try {
  const tMitu = keep({ who: mitu, res: await trip(mitu, { leaves_at: at(17, 30), twins_women_only: true }) }, 'mitu trip')
  const tNusrat = keep({ who: nusrat, res: await trip(nusrat, { leaves_at: at(17, 40), from_lat: 23.8212 }) }, 'nusrat trip')
  const tRafi = keep({ who: rafi, res: await trip(rafi, { leaves_at: at(17, 35) }) }, 'rafi trip')
  keep({ who: arif, res: await trip(arif, { leaves_at: at(19, 30) }) }, 'arif late trip')
  keep({ who: arif, res: await trip(arif, { leaves_at: at(17, 30), from_label: 'Bashundhara', from_lat: 23.8154, from_lng: 90.4255, to_label: 'Banani', to_lat: 23.7937, to_lng: 90.4066 }) }, 'arif other route')
  log('Made 5 test trips', 'Mitu women-only 5:30, Nusrat 5:40, Rafi 5:35, Arif 7:30 and on another route')

  const twinsOf = async (who, tripId) =>
    must(await who.client.rpc('my_route_twins'), 'twins').filter((t) => t.trip_id === tripId)

  const mituSees = await twinsOf(mitu, tMitu)
  if (mituSees.length !== 1 || mituSees[0].first_name !== 'Nusrat') fail(`Mitu should see only Nusrat, saw ${JSON.stringify(mituSees.map((t) => t.first_name))}`)
  if ('from_lat' in mituSees[0] || 'lat' in mituSees[0]) fail('coordinates must not be returned')
  log('Mitu (women only) sees only Nusrat', `${mituSees[0].minutes_apart} min apart, starts ${mituSees[0].start_m} m apart`)

  const rafiSees = await twinsOf(rafi, tRafi)
  if (rafiSees.some((t) => t.first_name === 'Mitu')) fail('Rafi must not see a women-only trip')
  if (!rafiSees.some((t) => t.first_name === 'Nusrat')) fail('Rafi should see Nusrat (she did not ask for women only)')
  if (rafiSees.some((t) => t.first_name === 'Arif')) fail('Arif (2 h later / other route) is not a twin')
  log('Rafi sees Nusrat, not Mitu (women only), not Arif (other time/route)')

  const bad = await rafi.client.rpc('ask_route_twin', { p_my_trip: tRafi, p_their_trip: tMitu })
  if (!bad.error) fail('asking someone who is not your twin should be refused')
  log('Refused: asking someone who is not your twin')

  const linkId = must(await mitu.client.rpc('ask_route_twin', { p_my_trip: tMitu, p_their_trip: tNusrat }), 'ask')
  const asked = (await twinsOf(nusrat, tNusrat)).find((t) => t.first_name === 'Mitu')
  if (asked?.link_status !== 'asked' || asked.i_asked) fail('Nusrat should see Mitu’s request')
  if (asked.full_name) fail('full names stay hidden until accepted')
  must(await nusrat.client.rpc('answer_route_twin', { p_link: linkId, p_accept: true }), 'accept')
  const done = (await twinsOf(mitu, tMitu))[0]
  if (done.link_status !== 'accepted' || done.full_name !== 'Nusrat Jahan') fail('Mitu should see the accepted twin with full name')
  log('Mitu asked, Nusrat accepted; full names shown now', done.full_name)

  const wrong = await mitu.client.rpc('answer_route_twin', { p_link: linkId, p_accept: false })
  if (!wrong.error) fail('only the person asked can answer')
  log('Refused: answering your own request')
  console.log('\nRoute Twins work end to end.')
} finally {
  for (const m of made) await m.who.client.from('trips').delete().eq('id', m.id)
  console.log('  (test trips removed)')
}
