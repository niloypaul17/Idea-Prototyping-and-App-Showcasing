// Calls the kb-sync Edge Function as a main admin (sign-in only, never creates accounts).
// Run after `npm run kb` and a function deploy: node scripts/kb-sync.mjs
import { loadEnv, demoUser } from './lib/env.mjs'
const env = loadEnv()
const admin = await demoUser(env, { email: 'admin.one@haatmilao.test', name: 'Haatmilao Admin' })
const { data, error } = await admin.client.functions.invoke('kb-sync', { body: {} })
if (error) {
  console.error('kb-sync failed:', error.message, await error.context?.text?.().catch(() => ''))
  process.exit(1)
}
console.log(data)
