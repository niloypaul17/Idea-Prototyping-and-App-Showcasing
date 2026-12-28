import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rubberBand } from '../src/lib/rubber.ts'
import { kickOf } from '../src/lib/elastic.ts'

test('a pull follows the finger at first and never reaches the limit', () => {
  assert.equal(rubberBand(0, 100), 0)
  assert.ok(rubberBand(10, 100) > 4 && rubberBand(10, 100) < 10)
  assert.ok(rubberBand(5000, 100) < 100)
  assert.equal(rubberBand(-40, 100), -rubberBand(40, 100))
})
test('a fast scroll that hits the end gives a small spring, a slow one none', () => {
  assert.equal(kickOf(0.2), 0)
  assert.ok(kickOf(3) > 4 && kickOf(3) <= 22)
  assert.ok(kickOf(100) <= 22)
  assert.equal(kickOf(-3), -kickOf(3))
})
