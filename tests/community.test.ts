import test from 'node:test'
import assert from 'node:assert/strict'
import { chosenOf, neededOf, type Rank } from '../src/lib/community.ts'

const circles = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
const quiet: Rank[] = [{ circle_id: 'a', activity: 0, members: 2 }, { circle_id: 'b', activity: 0, members: 9 }, { circle_id: 'c', activity: 0, members: 1 }]
const busy = quiet.map((r) => (r.circle_id === 'c' ? { ...r, activity: 3 } : r))
const id = (r: ReturnType<typeof neededOf<{ id: string }>>) => r.circle?.id

test('the chooser: one of mine, or all', () => {
  assert.equal(chosenOf(circles, 'b')?.id, 'b')
  for (const v of ['all', null, 'left-long-ago']) assert.equal(chosenOf(circles, v), null)
})
test('what is chosen at the top always wins', () => {
  assert.equal(id(neededOf(circles, 'b', { id: 'a', by: 'me', at: 0 }, busy)), 'b')
})
test('with All: my pick, then where I am active, then the AI, then the biggest', () => {
  assert.equal(id(neededOf(circles, 'all', { id: 'a', by: 'me', at: 0 }, busy)), 'a')
  assert.equal(id(neededOf(circles, 'all', { id: 'a', by: 'ai', at: 0 }, busy, 1)), 'c')
  const ai = neededOf(circles, 'all', { id: 'a', by: 'ai', at: 0 }, quiet, 1)
  assert.deepEqual([id(ai), ai.byAi, ai.unsure], ['a', true, false])
  const old = neededOf(circles, 'all', { id: 'a', by: 'ai', at: 0 }, quiet, 8 * 86_400_000)
  assert.deepEqual([id(old), old.byAi, old.unsure], ['b', false, true])
})
test('a community I left, no ranking yet, no community at all', () => {
  assert.equal(id(neededOf(circles, 'all', { id: 'gone', by: 'me', at: 0 }, busy)), 'c')
  assert.equal(id(neededOf(circles, 'all', null, [])), 'a')
  assert.deepEqual(neededOf([], 'all', null, []), { circle: null, byAi: false, unsure: false })
})
