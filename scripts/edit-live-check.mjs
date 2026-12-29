// Live: a demo user changes a post for real; it is deleted again.   WHO=nusrat node scripts/edit-live-check.mjs
import assert from 'node:assert/strict'
import { signedIn } from './lib/look.mjs'

const { db } = await signedIn(`${process.env.WHO ?? 'nusrat'}.demo@haatmilao.test`)
const run = async (fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(`${fn}: ${error.message}`); return data }
const id = await run('create_feed_post', { p_circle: null, p_body: 'Before #one', p_audience: 'private' })
try {
  await run('publish_unchecked', { p_id: id })
  await run('edit_feed_post', { p_id: id, p_body: 'After #two', p_audience: 'handshake' })
  const [row] = await run('feed_page', { p_scope: 'public', p_post: id })
  assert.deepEqual([row.body, row.audience, Boolean(row.extras.edited)], ['After #two', 'handshake', true])
  console.log('✔ the words and the audience are changed, and it says Edited')
} finally {
  await run('delete_feed_post', { p_id: id })
}
