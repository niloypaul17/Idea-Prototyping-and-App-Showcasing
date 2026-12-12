// Asks the live AI a few questions and prints the answer plus prompt size, to see RAG at work.
// Run: node scripts/rag-check.mjs "question one" "question two"
import { loadEnv, demoUser } from './lib/env.mjs'
const env = loadEnv()
const u = await demoUser(env, { email: 'sadia.demo@haatmilao.test', name: 'sadia' })
for (const q of process.argv.slice(2)) {
  const { data, error } = await u.client.functions.invoke('ai-assistant', { body: { text: q } })
  console.log('Q:', q, '\nA:', error ? error.message : data.reply, '\n  prompt_chars:', data?.prompt_chars, 'provider:', data?.provider, data?.latency_ms, 'ms\n')
}
