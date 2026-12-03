// Cancels "E2E test: ..." posts that test runs left open in the demo circle (only those, only
// while still open). Safe to run any time. Run: node scripts/cleanup-e2e.mjs
import { loadEnv, demoUser } from './lib/env.mjs'

const env = loadEnv()
const people = ['mitu', 'rafi', 'nusrat', 'arif']
let n = 0
for (const key of people) {
  const u = await demoUser(env, { email: `${key}.demo@haatmilao.test` })
  const { data } = await u.client
    .from('posts')
    .select('id, title')
    .eq('author_id', u.id)
    .eq('status', 'open')
    .like('title', 'E2E test:%')
  for (const p of data ?? []) {
    const { error } = await u.client.rpc('cancel_post', { p_post: p.id })
    console.log(error ? `✘ ${p.title}: ${error.message}` : `✔ cancelled: ${p.title}`)
    if (!error) n++
  }
}
console.log(`\n${n} leftover test post(s) cancelled.`)
