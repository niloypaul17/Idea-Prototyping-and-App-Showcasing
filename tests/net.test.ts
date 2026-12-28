import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { READS, isRead, makeFetch } from '../src/lib/net.ts'

const U = 'https://x.supabase.co'
const make = (answer: (n: number) => Response | Promise<Response>, more = {}) => {
  const calls: string[] = []
  const waits: number[] = []
  const go = makeFetch(((u: string) => (calls.push(u), answer(calls.length))) as unknown as typeof fetch, { wait: async (ms: number) => void waits.push(ms), ...more })
  return { go, calls, waits }
}
const later = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

test('what counts as a read', () => {
  assert.equal(isRead(`${U}/rest/v1/posts?select=*`, 'GET'), true)
  assert.equal(isRead(`${U}/rest/v1/rpc/feed_page`, 'POST'), true)
  for (const [u, m] of [['/rest/v1/posts', 'POST'], ['/rest/v1/rpc/create_post', 'POST'], ['/rest/v1/posts?id=eq.1', 'PATCH'], ['/auth/v1/token', 'POST'], ['/auth/v1/user', 'GET'], ['/storage/v1/object/a', 'GET'], ['/functions/v1/ai-task', 'POST']]) assert.equal(isRead(U + u, m), false, u)
})

test('every read function only reads, so says the newest migration', () => {
  const dir = 'supabase/migrations/'
  const all = readdirSync(dir).sort().map((f) => readFileSync(dir + f, 'utf8')).join('\n')
  for (const fn of READS) {
    const at = [...all.matchAll(new RegExp(`create (or replace )?function (public\\.)?${fn}\\s*\\(`, 'gi'))].pop()
    assert.ok(at, `${fn} is in a migration`)
    const text = all.slice(at.index), quote = text.indexOf('$')
    const tail = text.slice(text.indexOf(text.slice(quote, text.indexOf('$', quote + 1) + 1), quote + 2))
    assert.match(text.slice(0, quote) + tail.slice(0, tail.indexOf(';')), /\b(stable|immutable)\b/i, `${fn} is stable`)
  }
})

test('the same read twice goes out once, and both can read the answer', async () => {
  const { go, calls } = make(async () => (await later(5), Response.json({ a: 1 })))
  const [a, b] = await Promise.all([go(`${U}/rest/v1/posts`), go(`${U}/rest/v1/posts`)])
  assert.deepEqual([await a.json(), await b.json(), calls.length], [{ a: 1 }, { a: 1 }, 1])
  await go(`${U}/rest/v1/posts`)
  assert.equal(calls.length, 2, 'asked again later: a new answer')
})

test('another person, another body or something written in between: not shared', async () => {
  const { go, calls } = make(async () => (await later(5), Response.json(1)))
  const post = (body: string, who = 'a') => go(`${U}/rest/v1/rpc/feed_page`, { method: 'POST', body, headers: { authorization: who } })
  await Promise.all([post('1'), post('2'), post('1', 'b')])
  assert.equal(calls.length, 3)
  await Promise.all([go(`${U}/rest/v1/posts`), go(`${U}/rest/v1/rpc/create_post`, { method: 'POST' }), go(`${U}/rest/v1/posts`)])
  assert.equal(calls.length, 6)
})

test('one who stops waiting does not stop the other', async () => {
  const { go } = make(async () => (await later(10), Response.json(1)))
  const stop = new AbortController()
  const a = go(`${U}/rest/v1/posts`, { signal: stop.signal }), b = go(`${U}/rest/v1/posts`)
  stop.abort()
  await assert.rejects(a, { name: 'AbortError' })
  assert.equal(await (await b).json(), 1)
})

test('a read is tried again, with longer and longer waits or as long as the server says', async () => {
  const bad = make((n) => (n < 4 ? new Response('', { status: 503 }) : Response.json(1)))
  assert.equal((await bad.go(`${U}/rest/v1/posts`)).status, 200)
  assert.ok(bad.waits.length === 3 && bad.waits[0] < bad.waits[1] && bad.waits[1] < bad.waits[2], String(bad.waits))
  const told = make((n) => (n === 1 ? new Response('', { status: 429, headers: { 'retry-after': '2' } }) : Response.json(1)))
  await told.go(`${U}/rest/v1/posts`)
  assert.deepEqual(told.waits, [2000])
  const gone = make(() => Promise.reject(new TypeError('Failed to fetch')))
  await assert.rejects(gone.go(`${U}/rest/v1/posts`), TypeError)
  assert.equal(gone.calls.length, 4)
  const no = make(() => new Response('', { status: 400 }))
  await no.go(`${U}/rest/v1/posts`)
  assert.equal(no.calls.length, 1, 'a refusal is an answer')
})

test('what writes is never repeated', async () => {
  const { go, calls } = make(() => new Response('', { status: 503 }))
  await go(`${U}/rest/v1/rpc/create_post`, { method: 'POST' })
  assert.equal(calls.length, 1)
})

test('at most six reads at once, and a silent server is given up', async () => {
  let now = 0, most = 0
  const { go } = make(async () => (most = Math.max(most, ++now), await later(3), now--, Response.json(1)))
  await Promise.all(Array.from({ length: 20 }, (_, i) => go(`${U}/rest/v1/posts?id=${i}`)))
  assert.equal(most, 6)
  const silent = makeFetch(((_: string, i: RequestInit) => new Promise((_ok, no) => i.signal!.addEventListener('abort', () => no(i.signal!.reason)))) as unknown as typeof fetch, { limit: 5 })
  const alive = setTimeout(() => {}, 500)
  await assert.rejects(silent(`${U}/rest/v1/posts`), { name: 'TimeoutError' })
  clearTimeout(alive)
})
