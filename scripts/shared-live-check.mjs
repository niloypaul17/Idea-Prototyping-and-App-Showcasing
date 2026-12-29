// Live: what somebody without an account gets for a shared link. Two demo posts, deleted again.
//   WHO=rafi node scripts/shared-live-check.mjs     (5 posts an hour for each person)
import assert from 'node:assert/strict'
import { loadEnv, newClient } from './lib/env.mjs'
import { signedIn } from './lib/look.mjs'

const { db } = await signedIn(process.env.WHO && `${process.env.WHO}.demo@haatmilao.test`), nobody = newClient(loadEnv()), made = []
const see = async (kind, id) => { const { data, error } = await nobody.functions.invoke('shared', { body: { kind, id } }); if (error) throw error; return data.item }
try {
  const { data: home } = await db.from('circle_members').select('circle_id').limit(1).single()
  for (const audience of ['public', 'community']) {
    const { data: id, error } = await db.rpc('create_feed_post', { p_circle: home.circle_id, p_body: 'A test of shared links', p_audience: audience })
    if (error) throw error
    made.push(id)
    const { error: e } = await db.rpc('publish_unchecked', { p_id: id })
    if (e) throw e
  }
  assert.equal((await see('feed', made[0]))?.body, 'A test of shared links')
  assert.equal(await see('feed', made[1]), null)
  assert.ok((await nobody.rpc('shared_view', { p_kind: 'feed', p_ref: made[0] })).error, 'not without the function')
  console.log('✔ a public post opens, a community post does not, and the database cannot be asked directly')
} finally {
  for (const id of made) await db.rpc('delete_feed_post', { p_id: id })
}
