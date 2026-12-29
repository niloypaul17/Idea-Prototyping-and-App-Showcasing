// Live: a demo user changes a post for real: words, a sticker, a new photo with the AI check, and the lock on checked files. The
// post is deleted again.   WHO=nusrat node scripts/edit-live-check.mjs
import assert from 'node:assert/strict'
import { launch, signedIn } from './lib/look.mjs'

const { db, id: me } = await signedIn(`${process.env.WHO ?? 'nusrat'}.demo@haatmilao.test`)
const run = async (fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(`${fn}: ${error.message}`); return data }
const browser = await launch(), page = await browser.newPage({ viewport: { width: 600, height: 400 } })
await page.setContent('<body style="margin:0;height:100vh;background:linear-gradient(#8cc6e8 60%,#3f8f4f 60%)"><h1>A field</h1>')
const photo = await page.screenshot({ type: 'jpeg' })
await browser.close()

const id = await run('create_feed_post', { p_circle: null, p_body: 'Before #one', p_audience: 'private' })
const now = async () => (await run('feed_page', { p_scope: 'public', p_post: id }))[0]
const files = db.storage.from('feed-media'), send = (name) => files.upload(`${me}/${id}/${name}`, photo, { contentType: 'image/jpeg' })
const name = `${Date.now()}0.jpg`, path = `${me}/${id}/${name}`
try {
  await run('publish_unchecked', { p_id: id })
  await run('edit_feed_post', { p_id: id, p_body: 'After #two', p_audience: 'handshake' })
  let row = await now()
  assert.deepEqual([row.body, row.audience, row.status, Boolean(row.extras.edited)], ['After #two', 'handshake', 'published', true])
  console.log('✔ the words and the audience are changed, and it says Edited')

  assert.ok((await send('0.jpg')).error, 'only a new, long name may be added to a post that is up')
  const up = await send(name)
  assert.ok(!up.error, up.error?.message)
  await run('edit_feed_post', { p_id: id, p_body: 'After #two', p_audience: 'private', p_media: [{ kind: 'photo', path, w: 600, h: 400 }], p_dress: [{ filter: 'warm', overlays: [{ t: 'sticker', v: 'tea', x: 0.5, y: 0.5, s: 1 }, { t: 'pen', x: 0.5, y: 0.5, s: 1, p: [{ c: 'coral', w: 2, d: '100 100 500 500' }] }] }] })
  assert.equal((await now()).status, 'pending', 'only I see it until it is checked')
  const t0 = Date.now(), { data } = await db.functions.invoke('feed-scan', { body: { post_id: id } })
  for (let i = 0; i < 12 && (row = await now()).status === 'pending'; i++) await new Promise((ok) => setTimeout(ok, 5000))
  assert.deepEqual([row.status, row.media.length, row.extras.dress?.[0].filter, Boolean(row.extras.blur)], ['published', 1, 'warm', false])
  console.log(`✔ a new photo with a sticker and a drawing is up after the check (${Math.round((Date.now() - t0) / 1000)} s, ${data?.tried?.join(', ')})`)

  await files.remove([path])
  assert.ok((await send(name)).error, 'a checked file cannot be replaced')
  assert.ok((await files.download(path)).data, 'and is still there')
  console.log('✔ a checked file cannot be taken away or replaced')
  await run('edit_feed_post', { p_id: id, p_body: 'Words again', p_audience: 'private', p_media: [], p_dress: [] })
  row = await now()
  assert.deepEqual([row.status, row.media.length, row.extras.dress], ['published', 0, undefined])
  console.log('✔ the photo is out again')
} finally {
  await run('delete_feed_post', { p_id: id })
  await files.remove([path])
}
