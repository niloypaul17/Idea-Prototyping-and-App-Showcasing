import assert from 'node:assert/strict'
import { test } from 'node:test'
import { firstAnswer } from '../supabase/functions/_shared/firstAnswer.ts'

const after = <T,>(ms: number, v: T, bad = false) => new Promise<T>((ok, no) => setTimeout(() => (bad ? no(v) : ok(v)), ms))

test('a quick first model is the only one asked', async () => {
  const asked: string[] = []
  assert.equal(await firstAnswer(['a', 'b'], (m) => (asked.push(m), after(5, m)), 40), 'a')
  await after(60, 0)
  assert.deepEqual(asked, ['a'])
})
test('a failed model hands over at once, a slow one after the patience', async () => {
  assert.equal(await firstAnswer(['bad', 'b'], (m) => after(5, m, m === 'bad'), 5000), 'b')
  const t0 = Date.now()
  assert.equal(await firstAnswer(['slow', 'b'], (m) => after(m === 'slow' ? 2000 : 5, m), 30), 'b')
  assert.ok(Date.now() - t0 < 1000)
})
test('all failed: the error comes back, and a late good answer still counts', async () => {
  await assert.rejects(firstAnswer(['a', 'b'], (m) => after(5, new Error(m), true), 40), /b/)
  assert.equal(await firstAnswer(['late', 'bad'], (m) => after(m === 'late' ? 60 : 5, m, m === 'bad'), 20), 'late')
})
