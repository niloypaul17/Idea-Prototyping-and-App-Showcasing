// Live check of what can be added to a post: place, hashtags, tags, a date event, a shared tour with a join
// request. Two demo users; deletes its posts and cancels its tour. Run: node scripts/extras-live-check.mjs
import { demoUser, loadEnv } from './lib/env.mjs'
const env = loadEnv()
const mitu = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu' })
const rafi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi' })
const ok = (m, c, why) => console.log(c ? 'ok  ' : 'FAIL', m, c || !why ? '' : `(${why})`)
const circles = async (u) => ((await u.client.from('circle_members').select('circle_id').eq('user_id', u.id)).data ?? []).map((x) => x.circle_id)
const theirs = new Set(await circles(mitu))
const circle = (await circles(rafi)).find((c) => theirs.has(c))
const made = []
let tour
async function post(body, extras, mentions = []) {
  const { data: id, error } = await rafi.client.rpc('create_feed_post', { p_circle: circle, p_body: body, p_audience: 'community' })
  if (error) throw error
  made.push(id)
  const e = await rafi.client.rpc('set_post_extras', { p_id: id, p_extras: extras, p_mentions: mentions })
  ok('extras saved', !e.error, e.error?.message)
  const s = await rafi.client.functions.invoke('feed-scan', { body: { post_id: id } })
  ok('published after the check', s.data?.status === 'published', JSON.stringify(s.data ?? s.error?.message))
  return id
}
const seen = async (id) => (await mitu.client.rpc('feed_page', { p_scope: 'public', p_post: id })).data?.[0]
try {
  const tag = 'librarystudy'
  const a = await post(`Study meet in the library #${tag}`, { location: 'AIUB Campus', event: { kind: 'date', title: 'Study meet', at: '2027-01-10T17:00', place: 'Library' } }, [mitu.id])
  const p = await seen(a)
  ok('place and event reach a friend', p?.extras?.location === 'AIUB Campus' && p?.extras?.event?.title === 'Study meet')
  ok('tag shows', p?.social?.mentions?.some((m) => m.id === mitu.id))
  ok('hashtag page finds it', ((await mitu.client.rpc('feed_page', { p_scope: 'tag', p_tag: tag })).data ?? []).some((r) => r.id === a))
  ok('"I am going" works', (await mitu.client.rpc('toggle_going', { p_post: a })).data === true)
  await mitu.client.rpc('remove_my_tag', { p_post: a })
  ok('tagged person can remove the tag', !(await seen(a))?.social?.mentions?.length)

  const t = await rafi.client.rpc('create_tour', { p_title: 'Tea garden trip', p_destination: 'Sylhet', p_start: '2027-02-01', p_end: '2027-02-02', p_meet_label: null, p_meet_lat: null, p_meet_lng: null, p_meet_at: null })
  ok('tour created', !t.error, t.error?.message)
  tour = t.data?.id ?? t.data?.[0]?.id ?? t.data
  const b = await post('Anyone want to come to Sylhet with us?', { event: { kind: 'tour', ref: tour, title: 'x' } })
  ok('friend sees the tour as not joined', (await seen(b))?.social?.tour === 'none')
  const q = await mitu.client.rpc('request_tour_join', { p_post: b })
  ok('join request sent', !q.error, q.error?.message)
  ok('admin sees the request', ((await rafi.client.rpc('tour_requests', { p_tour: tour })).data ?? []).some((r) => r.user_id === mitu.id))
  ok('others cannot list requests', !((await mitu.client.rpc('tour_requests', { p_tour: tour })).data ?? []).length)
  const r = await rafi.client.rpc('respond_tour_request', { p_tour: tour, p_user: mitu.id, p_accept: true })
  ok('admin accepts', !r.error, r.error?.message)
  ok('friend is now a member', (await seen(b))?.social?.tour === 'member')
} finally {
  if (tour) await rafi.client.rpc('cancel_tour', { p_tour: tour })
  for (const id of made) await rafi.client.rpc('delete_feed_post', { p_id: id })
  console.log('cleaned up', made.length, 'posts')
}
