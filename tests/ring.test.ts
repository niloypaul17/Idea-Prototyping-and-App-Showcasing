// Tests for the feature ring maths (run with `npm test`; Node runs TypeScript directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  wrapAngle,
  cardOffset,
  cardLook,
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

test('cardLook: front card is full size, side cards shrink, back cards hide', () => {
  assert.deepEqual(cardLook(0), { scale: 1, opacity: 1 })
  assert.ok(cardLook(90).scale < cardLook(30).scale)
  assert.ok(cardLook(-90).scale < cardLook(-30).scale)
  assert.ok(cardLook(90).opacity < cardLook(30).opacity)
  assert.equal(cardLook(150).opacity, 0)
  assert.equal(cardLook(-150).opacity, 0)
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
