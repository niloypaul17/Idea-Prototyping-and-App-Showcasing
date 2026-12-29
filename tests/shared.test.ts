import assert from 'node:assert/strict'
import test from 'node:test'
import { afterLoginPath, arrived, rememberPath } from '../src/lib/afterLogin.ts'
import { sharedLink } from '../src/lib/shared.ts'

const id = '0b1f6a52-3c1e-4f6d-9a51-2f0c9f0d7e11'
test('links to one thing are shared links, pages of the app are not', () => {
  assert.deepEqual(sharedLink(`/feed/${id}`), { kind: 'feed', id })
  assert.equal(sharedLink(`/post/${id}`)?.kind, 'help')
  assert.equal(sharedLink(`/to-let/${id}`)?.kind, 'listing')
  assert.equal(sharedLink(`/games/g/${id}`)?.kind, 'game')
  assert.deepEqual(sharedLink('/events/join/AB12CD34'), { kind: 'event', id: 'AB12CD34' })
  for (const p of ['/', '/feed', `/messages/${id}`, `/events/${id}`, `/u/${id}`, `/feed/${id}/x`, `/games/g/${id}/edit`]) assert.equal(sharedLink(p), null, p)
})
test('after signing in people come back to the link, once, and to no other address', () => {
  const kept = new Map<string, string>()
  Object.assign(globalThis, { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) } })
  rememberPath('//evil.example')
  rememberPath(`/feed/${id}#https://evil.example`)
  assert.equal(afterLoginPath(), '/')
  const invite = `/events/join/AB12CD34#k=${'a'.repeat(22)}`
  for (const p of [`/feed/${id}`, invite]) {
    rememberPath(p)
    assert.equal(afterLoginPath(), p)
    arrived('/')
    assert.equal(afterLoginPath(), p)
    arrived(p)
    assert.equal(afterLoginPath(), '/')
  }
})
