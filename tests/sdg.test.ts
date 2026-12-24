import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { SDG_GOALS, wheelSegments } from '../src/lib/sdg.ts'

test('SDG_GOALS: the 17 goals in order, each with an official-style hex colour', () => {
  assert.equal(SDG_GOALS.length, 17)
  SDG_GOALS.forEach((g, i) => {
    assert.equal(g.n, i + 1)
    assert.match(g.color, /^#[0-9A-F]{6}$/)
    assert.ok(g.name.length > 2)
  })
  assert.equal(SDG_GOALS[0].color, '#E5243B') // goal 1, no poverty
})

test('every goal has its official icon as a local file', () => {
  for (const g of SDG_GOALS) assert.ok(existsSync(`public/sdg/${g.n}.svg`), `public/sdg/${g.n}.svg`)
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
