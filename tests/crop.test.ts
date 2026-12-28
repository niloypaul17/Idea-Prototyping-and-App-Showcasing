import assert from 'node:assert/strict'
import test from 'node:test'
import { cropBox, moveCrop } from '../src/lib/crop.ts'

const middle = { cx: 0.5, cy: 0.5, zoom: 1 }

test('at first it keeps the middle, as big as the shape allows', () => {
  assert.deepEqual(cropBox(600, 400, 1, middle), { x: 100, y: 0, w: 400, h: 400 })
  assert.deepEqual(cropBox(900, 1200, 2, middle), { x: 0, y: 375, w: 900, h: 450 })
})
test('pulling the photo to the right shows more of its left side, and stops at the edge', () => {
  const c = moveCrop(600, 400, 1, middle, 0.1, 0)
  assert.equal(Math.round(cropBox(600, 400, 1, c).x), 60)
  const end = moveCrop(600, 400, 1, middle, 9, 9)
  assert.deepEqual(cropBox(600, 400, 1, end), { x: 0, y: 0, w: 400, h: 400 })
  // not stuck: the way back starts at once
  assert.ok(cropBox(600, 400, 1, moveCrop(600, 400, 1, end, -0.1, 0)).x > 30)
})
test('zoom stays between 1 and 4 and inside the photo', () => {
  assert.equal(moveCrop(600, 400, 1, middle, 0, 0, 99).zoom, 4)
  const b = cropBox(600, 400, 1, moveCrop(600, 400, 1, { cx: 1, cy: 1, zoom: 4 }, 0, 0, 0.2))
  assert.deepEqual([b.x, b.y, b.w], [200, 0, 400])
})
