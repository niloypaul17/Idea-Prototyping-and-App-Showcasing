// Tests for the feature ring maths (run with `npm test`; Node runs TypeScript directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  wrapAngle,
  cardOffset,
  slotLook,
  nearestIndex,
  snapTarget,
  releaseVelocity,
} from '../src/lib/ring.ts'

test('wrapAngle keeps angles in (-180, 180]', () => {
  assert.equal(wrapAngle(190), -170)
  assert.equal(wrapAngle(-180), 180)
  assert.equal(wrapAngle(720), 0)
  assert.equal(wrapAngle(-200), 160)
})

test('cardOffset says how far a card is from the front', () => {
  assert.equal(cardOffset(0, 0, 8), 0)
  assert.equal(cardOffset(0, 2, 8), 90)
  assert.equal(cardOffset(-90, 2, 8), 0)
  assert.equal(cardOffset(0, 7, 8), -45)
})

test('nearestIndex picks the card closest to the front', () => {
  assert.equal(nearestIndex(0, 8), 0)
  assert.equal(nearestIndex(-44, 8), 1)
  assert.equal(nearestIndex(30, 8), 7)
  assert.equal(nearestIndex(-3600 - 90, 8), 2)
})

test('slotLook: centre card is full size and flat', () => {
  assert.deepEqual(slotLook(0, 400), {
    x: 0,
    y: 0,
    z: 0,
    rotate: 0,
    tilt: 0,
    scale: 1,
    opacity: 1,
    dim: 0,
  })
})

test('slotLook: side cards sit left/right, turn inward and shrink with distance', () => {
  assert.equal(slotLook(1, 400).x, 108)
  assert.equal(slotLook(-1, 400).x, -108)
  assert.ok(slotLook(1, 400).rotate < 0 && slotLook(-1, 400).rotate > 0)
  assert.ok(slotLook(2, 400).scale < slotLook(1, 400).scale)
  assert.ok(slotLook(1, 400).scale < slotLook(0, 400).scale)
  const mid = slotLook(1.5, 400).x
  assert.ok(mid > slotLook(1, 400).x && mid < slotLook(2, 400).x)
})

test('slotLook: five cards show solid (centre + two each side), the rest hide', () => {
  assert.equal(slotLook(1, 400).opacity, 1)
  assert.equal(slotLook(2, 400).opacity, 1)
  assert.equal(slotLook(-2, 400).opacity, 1)
  assert.equal(slotLook(3, 400).opacity, 0)
  assert.equal(slotLook(-4, 400).opacity, 0)
})

test('slotLook: side cards are softly veiled, more the further out they are', () => {
  assert.ok(slotLook(1, 400).dim > 0)
  assert.ok(slotLook(2, 400).dim > slotLook(1, 400).dim)
  assert.ok(slotLook(2, 400).dim < 0.5)
})

test('snapTarget turns the ring to the nearest card without spinning round', () => {
  assert.equal(snapTarget(-50, 8), -45)
  assert.equal(snapTarget(-3600 - 50, 8), -3600 - 45)
  assert.equal(snapTarget(10, 8), 0)
})

test('releaseVelocity: a quick flick keeps its speed, a held finger lets go without a fling', () => {
  assert.equal(releaseVelocity(8, 16), 8)
  assert.equal(releaseVelocity(-8, 40), -8)
  assert.equal(releaseVelocity(8, 200), 0)
  assert.equal(releaseVelocity(30, 16), 12)
  assert.equal(releaseVelocity(-30, 16), -12)
})

// Home's ring bends up like a smile: side cards rise and tilt along the curve; without `smile` it is flat.
test('slotLook smile: side cards rise more the further out, centre sits lowest', () => {
  const c = slotLook(0, 400, 36)
  const one = slotLook(1, 400, 36)
  const two = slotLook(2, 400, 36)
  assert.ok(c.y > one.y && one.y > two.y) // screen y grows downward, so smaller = higher
  assert.equal(slotLook(-1, 400, 36).y, one.y) // both sides rise the same
  assert.equal(c.y - two.y, 36) // the outer cards rise by `smile` px
})

test('slotLook smile: left cards tilt one way, right cards the other, like the edge of a smile', () => {
  assert.ok(slotLook(1, 400, 36).tilt < 0) // right side: turned anticlockwise
  assert.ok(slotLook(-1, 400, 36).tilt > 0) // left side: turned clockwise
  assert.ok(Math.abs(slotLook(2, 400, 36).tilt) > Math.abs(slotLook(1, 400, 36).tilt))
  assert.equal(slotLook(0, 400, 36).tilt, 0)
})

test('slotLook without smile stays flat (welcome page)', () => {
  assert.equal(slotLook(2, 400).y, 0)
  assert.equal(slotLook(2, 400).tilt, 0)
})
