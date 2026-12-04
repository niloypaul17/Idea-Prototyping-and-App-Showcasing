import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lensPoints, lensPolygon } from '../src/lib/lens.ts'
import { orbitSlot } from '../src/lib/orbit.ts'

const dist = (p: [number, number], c: [number, number]) => Math.hypot(p[0] - c[0], p[1] - c[1])

test('lensPoints: gives n points', () => {
  assert.equal(lensPoints(100, 100, 50, 0, 0, 0, true, 48).length, 48)
  assert.equal(lensPoints(100, 100, 50, 0, 0, 0, true, 12).length, 12)
})

test('lensPoints: radius 0 collapses to the centre', () => {
  for (const p of lensPoints(30, 40, 0, 5, 5, 1)) assert.deepEqual(p, [30, 40])
})

test('lensPoints: standing still without wobble is a circle', () => {
  for (const p of lensPoints(200, 120, 80, 0, 0, 3, false))
    assert.ok(Math.abs(dist(p, [200, 120]) - 80) < 1e-6)
})

test('lensPoints: wobble stays small (under 5% of the radius)', () => {
  for (const t of [0, 0.7, 2.3, 9])
    for (const p of lensPoints(0, 0, 100, 0, 0, t, true))
      assert.ok(Math.abs(dist(p, [0, 0]) - 100) <= 5)
})

test('lensPoints: a fast move stretches it along the motion and thins it across', () => {
  // moving right: points at angle 0 (right) and PI (left) are along the motion
  const pts = lensPoints(0, 0, 100, 40, 0, 0, false, 4) // angles 0, 90, 180, 270 deg
  const along = dist(pts[0], [0, 0])
  const across = dist(pts[1], [0, 0])
  assert.ok(along > 110, `along ${along}`)
  assert.ok(along <= 135.0001, 'at most +35%')
  assert.ok(across < 100, `across ${across}`)
})

test('lensPolygon: CSS polygon in px', () => {
  assert.equal(
    lensPolygon([
      [1, 2],
      [3.456, 4],
    ]),
    'polygon(1.0px 2.0px, 3.5px 4.0px)',
  )
})

test('orbitSlot: the front item (angle 0) is lowest, biggest and on top', () => {
  const front = orbitSlot(0, 10, 0, 120)
  const back = orbitSlot(5, 10, 0, 120)
  assert.ok(Math.abs(front.x) < 1e-6)
  assert.ok(front.y > back.y, 'front sits lower on screen')
  assert.ok(front.scale > back.scale)
  assert.ok(front.z > back.z)
})

test('orbitSlot: turning the ring by one step moves item 1 to the front', () => {
  const a = orbitSlot(1, 10, -36, 120)
  assert.ok(Math.abs(a.x) < 1e-6)
  assert.equal(a.z, orbitSlot(0, 10, 0, 120).z)
})
