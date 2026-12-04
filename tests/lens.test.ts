import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gooContours, smoothPath } from '../src/lib/lens.ts'
import { orbitSlot, orbitRadius } from '../src/lib/orbit.ts'

const dist = (p: [number, number], c: [number, number]) => Math.hypot(p[0] - c[0], p[1] - c[1])

test('gooContours: one drop is a circle of its radius', () => {
  const loops = gooContours([{ x: 200, y: 150, r: 60 }], 5)
  assert.equal(loops.length, 1)
  assert.ok(loops[0].length > 30)
  for (const p of loops[0]) assert.ok(Math.abs(dist(p, [200, 150]) - 60) < 2.5, `${dist(p, [200, 150])}`)
})

test('gooContours: two drops far apart are two blobs', () => {
  const loops = gooContours(
    [
      { x: 0, y: 0, r: 30 },
      { x: 300, y: 0, r: 30 },
    ],
    5,
  )
  assert.equal(loops.length, 2)
})

test('gooContours: two drops close together melt into one blob, fuller than either', () => {
  const loops = gooContours(
    [
      { x: 0, y: 0, r: 40 },
      { x: 70, y: 0, r: 40 },
    ],
    5,
  )
  assert.equal(loops.length, 1)
  // the neck between them is filled in: the outline passes above the middle point
  const mid = loops[0].filter((p) => Math.abs(p[0] - 35) < 4)
  assert.ok(mid.length >= 2)
  assert.ok(mid.some((p) => Math.abs(p[1]) > 15))
})

test('gooContours: no drops (or radius 0) gives nothing', () => {
  assert.deepEqual(gooContours([], 5), [])
  assert.deepEqual(gooContours([{ x: 0, y: 0, r: 0 }], 5), [])
})

test('smoothPath: closed curve through every loop', () => {
  const d = smoothPath([
    [
      [0, 0],
      [10, 0],
      [10, 10],
    ],
    [
      [50, 50],
      [60, 50],
      [60, 60],
    ],
  ])
  assert.equal((d.match(/M/g) ?? []).length, 2)
  assert.equal((d.match(/Z/g) ?? []).length, 2)
  assert.ok(d.startsWith('M0.0 0.0C'))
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

test('orbitRadius: fits a phone, wider on tablets and laptops', () => {
  assert.equal(orbitRadius(375), 141.5)
  assert.equal(orbitRadius(320), 114)
  assert.equal(orbitRadius(800), 210)
  assert.equal(orbitRadius(1440), 250)
})
