// Live story check with two demo users: photo story, AI scan, visibility, view list, delete. Cleans up.
import { demoUser, loadEnv } from './lib/env.mjs'
const env = loadEnv()
const mitu = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu' })
const rafi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi' })
const ok = (m, c) => console.log(c ? 'ok  ' : 'FAIL', m)
const mine = new Set(((await mitu.client.from('circle_members').select('circle_id').eq('user_id', mitu.id)).data ?? []).map((x) => x.circle_id))
const circle = ((await rafi.client.from('circle_members').select('circle_id').eq('user_id', rafi.id)).data ?? []).map((x) => x.circle_id).find((c) => mine.has(c))
let sid
try {
  const { data: id, error } = await mitu.client.rpc('create_story', { p_circle: circle, p_text: 'Sunny day on campus', p_audience: 'community' })
  if (error) throw error
  sid = id
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  const path = `${mitu.id}/${id}/0.png`
  const up = await mitu.client.storage.from('feed-media').upload(path, png, { contentType: 'image/png' })
  ok('photo upload allowed (policy fix)', !up.error)
  if (up.error) console.log('   ', up.error.message)
  const at = await mitu.client.rpc('attach_feed_media', { p_id: id, p_media: [{ path, kind: 'photo' }] })
  ok('media attached', !at.error)
  ok('rafi cannot see it while pending', !((await rafi.client.rpc('stories_list')).data ?? []).some((s) => s.id === id))
  const sc = await mitu.client.functions.invoke('feed-scan', { body: { post_id: id } })
  console.log('   scan ->', JSON.stringify(sc.data ?? sc.error?.message))
  ok('story published after scan', sc.data?.status === 'published')
  const l = (await rafi.client.rpc('stories_list')).data ?? []
  ok('rafi sees the story', l.some((s) => s.id === id))
  const u = await rafi.client.storage.from('feed-media').createSignedUrls([path], 60)
  ok('rafi gets a signed link', Boolean(u.data?.[0]?.signedUrl))
  ok('view recorded', !(await rafi.client.rpc('record_story_view', { p_id: id })).error)
  ok('owner sees 1 viewer', ((await mitu.client.rpc('story_viewers', { p_id: id })).data ?? []).length === 1)
  ok('rafi cannot read the viewer list', ((await rafi.client.rpc('story_viewers', { p_id: id })).data ?? []).length === 0)
  const feed = (await rafi.client.rpc('feed_page', { p_scope: 'community', p_circle: circle, p_limit: 20 })).data ?? []
  ok('story is not in the feed', !feed.some((r) => r.id === id))
} finally {
  if (sid) {
    const r = await mitu.client.rpc('delete_feed_post', { p_id: sid })
    const paths = (r.data ?? []).map((m) => m.path)
    if (paths.length) await mitu.client.storage.from('feed-media').remove(paths)
    console.log('cleaned up')
  }
}
