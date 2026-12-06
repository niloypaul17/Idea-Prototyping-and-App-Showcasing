// End-to-end test of banning through the admin-ban Edge Function, on the real Supabase project:
// a main admin bans a throwaway account (it can no longer sign in), unbans it (it can again),
// and the function refuses: banning the other main admin, banning yourself, and an ordinary member.
// The throwaway account deletes itself at the end (delete-account).
//
// Run: node scripts/e2e-admin.mjs   (needs DEMO_PASSWORD in .env.local; run seed-demo.mjs first)
import { loadEnv, demoUser, newClient, must } from './lib/env.mjs'

const env = loadEnv()
const log = (step, detail = '') => console.log(`✔ ${step}${detail ? `: ${detail}` : ''}`)
const fail = (msg) => {
  console.error(`✘ ${msg}`)
  process.exit(1)
}

// the HTTP status of a function call (supabase-js puts the response in error.context)
async function call(client, body) {
  const { data, error } = await client.functions.invoke('admin-ban', { body })
  if (!error) return { status: 200, data }
  const res = error.context
  const text = res && typeof res.json === 'function' ? await res.json().catch(() => ({})) : {}
  return { status: res?.status ?? 0, data: text }
}

const adminOne = await demoUser(env, { email: 'admin.one@haatmilao.test', name: 'Haatmilao Admin' })
const adminTwo = await demoUser(env, { email: 'admin.two@haatmilao.test', name: 'Support Admin' })
const mitu = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
const email = `e2e.ban.${Date.now()}@haatmilao.test`
const temp = await demoUser(env, { email, name: 'Ban Test' })
log('Throwaway account made')

const signIn = async () =>
  (await newClient(env).auth.signInWithPassword({ email, password: env.DEMO_PASSWORD })).error

// 1. ban
let r = await call(adminOne.client, { user_id: temp.id, banned: true, reason: 'e2e test' })
if (r.status !== 200) fail(`ban: ${r.status} ${JSON.stringify(r.data)}`)
const banned = await signIn()
if (!banned) fail('a banned account could still sign in')
log('Banned: sign-in refused', banned.message)
const status = must(await adminOne.client.rpc('admin_user', { p_user: temp.id }), 'admin_user')
if (status.ban?.reason !== 'e2e test') fail('ban not recorded')
log('Ban recorded with its reason')

// 2. unban
r = await call(adminOne.client, { user_id: temp.id, banned: false })
if (r.status !== 200) fail(`unban: ${r.status}`)
if (await signIn()) fail('an unbanned account could not sign in')
log('Unbanned: sign-in works again')

// 3. refusals
r = await call(adminOne.client, { user_id: adminTwo.id, banned: true })
if (r.status !== 403) fail(`banning the other main admin gave ${r.status}`)
log('The other main admin can\'t be banned', r.data.error)
r = await call(adminOne.client, { user_id: adminOne.id, banned: true })
if (r.status !== 400) fail(`banning yourself gave ${r.status}`)
log('You can\'t ban yourself', r.data.error)
r = await call(mitu.client, { user_id: temp.id, banned: true })
if (r.status !== 403) fail(`an ordinary member got ${r.status}`)
log('An ordinary member can\'t ban', r.data.error)

// 4. clean up: the throwaway account deletes itself
const again = newClient(env)
must(await again.auth.signInWithPassword({ email, password: env.DEMO_PASSWORD }), 'sign in to delete')
const del = await again.functions.invoke('delete-account', { body: { confirm: 'DELETE' } })
if (del.error) fail('could not delete the throwaway account')
log('Throwaway account deleted')

console.log('\nBanning works end to end.')
