import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rubberBand } from '../src/lib/rubber.ts'
import { settle } from '../src/lib/elastic.ts'

test('a pull follows the finger at first and never reaches the limit', () => {
  assert.equal(rubberBand(0, 100), 0)
  assert.ok(rubberBand(10, 100) > 4 && rubberBand(10, 100) < 10)
  assert.ok(rubberBand(5000, 100) < 100)
  assert.equal(rubberBand(-40, 100), -rubberBand(40, 100))
})
test('let go: starts gently, never swings past its place, ends at 0', () => {
  const way = settle(100, 0)
  assert.ok(way[0] - way[1] < 3, `the first step is small: ${way[1]}`)
  assert.ok(way.every((y, i) => y >= 0 && (!i || y <= way[i - 1])))
  assert.equal(way.at(-1), 0)
})
test('a fast scroll that hits the end goes on at its own speed, slower and slower, and comes back', () => {
  const way = settle(0, 2), top = Math.max(...way)
  assert.ok(way[1] > 24 && way[1] < 34, `goes on at 2 px per ms: ${way[1]}`)
  assert.ok(top > 50 && top < 70, `top ${top}`)
  assert.ok(Math.max(...settle(0, 100)) < 95)
  assert.equal(Math.min(...settle(0, -2)), -top)
})
