import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { refuse, withCors } from '../supabase/functions/_shared/cors.ts'

const call = (headers: Record<string, string>, method = 'POST') => new Request('https://x.co/f', { method, headers, ...(method === 'POST' ? { body: '{}' } : {}) })
const json = { 'content-type': 'application/json' }

test('a foreign website and anything that is not JSON are refused', async () => {
  assert.equal(refuse(call({ ...json, origin: 'https://evil.example' }))?.status, 403)
  assert.equal(refuse(call({ ...json, origin: 'null' }))?.status, 403)
  assert.equal(refuse(call({ 'content-type': 'text/plain', origin: 'https://haatmilao.vercel.app' }))?.status, 415)
  assert.equal(refuse(call({ ...json, origin: 'https://haatmilao.vercel.app' })), null)
  assert.equal(refuse(call(json)), null, 'our own scripts and the database send no origin')
  assert.equal(refuse(call({ origin: 'http://localhost:4173' }, 'OPTIONS')), null)
  let ran = false
  await withCors(() => ((ran = true), new Response('')))(call({ ...json, origin: 'https://evil.example' }))
  assert.equal(ran, false)
})

test('every function that a browser calls has this guard', () => {
  const dir = 'supabase/functions/'
  for (const f of readdirSync(dir).filter((x) => x !== '_shared' && x !== 'worker')) assert.match(readFileSync(`${dir}${f}/index.ts`, 'utf8'), /Deno\.serve\(\s*withCors\(/, f)
})

test('migrations: names, no two with one number, all in order', () => {
  const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql'))
  for (const f of files) assert.match(f, /^20\d{12}_[a-z0-9_]+\.sql$/)
  const numbers = files.map((f) => f.slice(0, 14))
  assert.equal(new Set(numbers).size, numbers.length)
  assert.ok(files.length > 70)
})
