// Live check of ai-task: translate works, tricks and phone numbers are stopped, bad tasks are refused.
// Run: node scripts/e2e-ai-task.mjs  (signs in as a demo user; uses 2 AI calls)
import { loadEnv, demoUser } from './lib/env.mjs'
const env = loadEnv()
const u = await demoUser(env, { email: 'tanvir.demo@haatmilao.test', name: 'tanvir' })
const call = async (body) => (await u.client.functions.invoke('ai-task', { body })).data ?? null
const ask = async (body) => {
  const r = await u.client.functions.invoke('ai-task', { body })
  if (r.error) return { status: r.error.context?.status, ...(await r.error.context?.json().catch(() => ({}))) }
  return r.data
}
let fail = 0
const check = (name, ok, got) => { console.log(`${ok ? '✔' : '✘'} ${name}`, ok ? '' : JSON.stringify(got)); if (!ok) fail++ }
const t = await ask({ task: 'translate', text: 'Can you meet me at the library gate at 5?', to: 'bn' })
check('translate to Bangla', /[ঀ-৿]/.test(t?.text ?? ''), t)
check('phone number blocked', (await ask({ task: 'translate', text: 'call me 01712345678', to: 'bn' }))?.blocked === 'personal_data', null)
check('unknown task refused', (await ask({ task: 'write_essay' }))?.status === 400, null)
check('thanks needs a real post of mine', (await ask({ task: 'thanks', post_id: '00000000-0000-4000-8000-000000000000', sticker: 'thanks' }))?.status === 403, null)
process.exit(fail ? 1 : 0)
