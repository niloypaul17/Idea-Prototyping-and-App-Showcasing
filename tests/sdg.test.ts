import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SDG_GOALS, SERVED, wheelSegments } from '../src/lib/sdg.ts'

test('SDG_GOALS: the 17 goals in order, each with an official-style hex colour', () => {
  assert.equal(SDG_GOALS.length, 17)
  SDG_GOALS.forEach((g, i) => {
    assert.equal(g.n, i + 1)
    assert.match(g.color, /^#[0-9A-F]{6}$/)
    assert.ok(g.name.length > 2)
  })
  assert.equal(SDG_GOALS[0].color, '#E5243B') // goal 1, no poverty
})

test('SERVED: the goals Haatmilao works on', () => {
  assert.deepEqual([...SERVED].sort((a, b) => a - b), [3, 4, 5, 8, 10, 11, 12, 13])
})

test('wheelSegments: one closed ring slice per goal, the first one starting at the top', () => {
  const segs = wheelSegments(17, 40, 100)
  assert.equal(segs.length, 17)
  for (const s of segs) {
    assert.ok(s.d.startsWith('M'))
    assert.ok(s.d.trim().endsWith('Z'))
  }
  // the first slice starts straight up from the centre, on the outer edge: (0, -100)
  assert.ok(segs[0].d.startsWith('M0.00 -100.00'), segs[0].d.slice(0, 20))
  // its label sits halfway across the ring, a little clockwise of the top
  const { x, y } = segs[0].label
  assert.ok(Math.abs(Math.hypot(x, y) - 70) < 0.01)
  assert.ok(x > 0 && y < 0)
})
