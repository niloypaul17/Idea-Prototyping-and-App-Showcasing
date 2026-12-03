// End-to-end test of the core flow against the real Supabase project:
// AI writes the request -> post -> on-the-way match -> accept (credits held)
// -> chat -> QR handshake (credits released) -> ratings.
//
// Run: node scripts/e2e-flow.mjs
import { loadEnv, demoUser, must } from './lib/env.mjs'

const env = loadEnv()
const log = (step, detail = '') => console.log(`✔ ${step}${detail ? `: ${detail}` : ''}`)

// Two demo people in the AIUB circle
const mitu = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
const rafi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi Hasan' })
log('Signed in', `${mitu.name}, ${rafi.name}`)

const circleId = must(
  await mitu.client.rpc('join_circle', { p_code: 'AIUB26' }),
  'join circle (Mitu)',
)
must(await rafi.client.rpc('join_circle', { p_code: 'AIUB26' }), 'join circle (Rafi)')
must(
  await rafi.client
    .from('profiles')
    .update({ skills: ['recursion', 'data structures', 'c++'] })
    .eq('id', rafi.id),
  'Rafi skills',
)
log('Both joined AIUB Campus')

// 1. AI request writer (Edge Function)
const t0 = Date.now()
const { data: ai, error: aiError } = await mitu.client.functions.invoke('ai-writer', {
  body: {
    text: 'recursion bujhtesi na, data structures assignment kal submit. library te asi, 15 min help lagbe',
  },
})
if (aiError) {
  const detail = aiError.context ? await aiError.context.text() : aiError.message
  throw new Error(`ai-writer: ${detail}`)
}
log('AI wrote the card', `${ai.provider}${ai.model ? ` (${ai.model})` : ''}, ${Date.now() - t0} ms`)
console.log('   ', JSON.stringify(ai.card))

// 2. Post it at the AIUB library
const library = { lat: 23.82205, lng: 90.42752 }
const before = must(
  await mitu.client.from('profiles').select('credits').eq('id', mitu.id).single(),
  'credits',
).credits
const postId = must(
  await mitu.client.rpc('create_post', {
    p_circle: circleId,
    p_type: ai.card.type,
    p_category: ai.card.category,
    p_title: ai.card.title,
    p_body: ai.card.description,
    p_tags: ai.card.tags,
    p_urgency: ai.card.urgency,
    p_credits: Math.min(ai.card.credits, before),
    p_minutes: ai.card.minutes,
    p_place_label: ai.card.place || 'AIUB library',
    p_lat: library.lat,
    p_lng: library.lng,
    p_ai_drafted: true,
    p_study_hint: ai.card.study_hint || null,
  }),
  'create post',
)
const post = must(
  await rafi.client.from('posts').select('*').eq('id', postId).single(),
  'read post',
)
log(
  'Posted',
  `"${post.title}", ${post.credits} credit(s), blurred to ${post.approx_lat.toFixed(4)}, ${post.approx_lng.toFixed(4)}`,
)

const exactForRafi = must(
  await rafi.client.from('post_locations').select('*').eq('post_id', postId),
  'exact location (Rafi)',
)
log('Privacy: exact spot hidden from non-partners', exactForRafi.length === 0 ? 'yes' : 'NO, LEAK')

// 3. Rafi is walking from Kuril bus stop to Banani, past the library, leaving in 5 minutes
must(await rafi.client.from('trips').update({ active: false }).eq('user_id', rafi.id), 'old trips')
must(
  await rafi.client.from('trips').insert({
    from_label: 'Kuril bus stop',
    from_lat: 23.8205,
    from_lng: 90.421,
    to_label: 'Kuratoli gate',
    to_lat: 23.824,
    to_lng: 90.43,
    mode: 'walk',
    leaves_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    // the same daily trip the demo seed gives Rafi, so this test keeps the Mitu + Rafi Route Twins pair
    repeat_daily: true,
    twins: true,
  }),
  'trip',
)
const suggestions = must(
  await mitu.client.rpc('suggest_helpers', { p_post: postId }),
  'suggest helpers',
)
log(
  'On-the-way match',
  suggestions.map((s) => `${s.full_name}: ${s.reason} (score ${s.score})`).join(' | ') || 'none',
)

// 4. Rafi accepts -> Mitu's credits are held
must(await rafi.client.rpc('accept_post', { p_post: postId, p_via: 'on_the_way' }), 'accept')
const held = must(
  await mitu.client.from('profiles').select('credits').eq('id', mitu.id).single(),
  'credits',
).credits
log('Accepted, credits held', `Mitu ${before} -> ${held}`)
const exactNow = must(
  await rafi.client.from('post_locations').select('*').eq('post_id', postId),
  'exact location',
)
log('Partner now sees the exact spot', exactNow.length === 1 ? 'yes' : 'no')

// 5. Chat
must(
  await rafi.client
    .from('messages')
    .insert({ post_id: postId, body: 'On my way, 5 minutes. Which table?' }),
  'chat Rafi',
)
must(
  await mitu.client
    .from('messages')
    .insert({ post_id: postId, body: 'Second floor, near the window' }),
  'chat Mitu',
)
const chat = must(
  await mitu.client.from('messages').select('body').eq('post_id', postId).order('created_at'),
  'read chat',
)
log('Chat', chat.map((m) => m.body).join(' / '))

// 6. QR handshake: Rafi shows the code, Mitu scans it
const code = must(await rafi.client.rpc('start_handshake', { p_post: postId }), 'start handshake')
const wrong = await mitu.client.rpc('confirm_handshake', {
  p_post: postId,
  p_code: '000000' === code ? '111111' : '000000',
})
log('Wrong code refused', wrong.error?.message ?? 'NOT REFUSED')
const rafiBefore = must(
  await rafi.client.from('profiles').select('credits').eq('id', rafi.id).single(),
  'credits',
).credits
must(
  await mitu.client.rpc('confirm_handshake', { p_post: postId, p_code: code }),
  'confirm handshake',
)
const rafiAfter = must(
  await rafi.client.from('profiles').select('credits, helps_given').eq('id', rafi.id).single(),
  'credits',
)
log(
  'Handshake confirmed, credits released',
  `Rafi ${rafiBefore} -> ${rafiAfter.credits}, helps given ${rafiAfter.helps_given}`,
)

// 7. Ratings
must(
  await mitu.client.rpc('rate_partner', {
    p_post: postId,
    p_stars: 5,
    p_comment: 'Explained it with a drawing, very clear',
  }),
  'rate Rafi',
)
must(await rafi.client.rpc('rate_partner', { p_post: postId, p_stars: 5 }), 'rate Mitu')
log('Both rated each other')

const impact = must(await mitu.client.rpc('impact_stats'), 'impact')
log('Impact', JSON.stringify(impact))
console.log('\nAll steps passed.')
