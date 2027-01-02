import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLEATS, drawFold, pleat } from '../src/lib/fold.ts'

const all = (p: number, dir: 1 | -1) => Array.from({ length: PLEATS }, (_, i) => pleat(p, i, PLEATS, dir).old)

test('at the start only the old picture, at the end only the new one', () => {
  for (const dir of [1, -1] as const) {
    assert.ok(all(0, dir).every((x) => x === 1))
    assert.ok(all(1, dir).every((x) => x === 0))
    assert.ok(all(-3, dir).every((x) => x === 1) && all(4, dir).every((x) => x === 0), 'a finger past the edge')
  }
})
test('it runs from the side the next picture comes from, and never back', () => {
  const half = all(0.5, 1)
  assert.ok(half[0] > 0.95 && half[PLEATS - 1] < 0.05)
  assert.deepEqual(all(0.5, -1), [...half].reverse())
  for (let p = 0; p < 1; p += 0.05) all(p, 1).forEach((x, i) => assert.ok(all(p + 0.05, 1)[i] <= x + 1e-9))
})
test('the faces fill the whole width, without a gap', () => {
  for (const dir of [1, -1] as const) {
    const spans: [number, number][] = []
    let m = [1, 0, 0, 1, 0, 0]
    const c = { setTransform: (...x: number[]) => void (m = x), clearRect() {}, fillRect() {}, drawImage: (...a: number[]) => void spans.push([m[4], m[4] + m[0] * a[3]]) }
    drawFold(c as never, {} as never, {} as never, 0.47, dir, 780, 800, 2)
    spans.sort((a, b) => a[0] - b[0])
    assert.ok(Math.abs(spans[0][0]) < 0.01 && spans.at(-1)![1] > 779)
    for (let i = 1; i < spans.length; i++) assert.ok(spans[i][0] - spans[i - 1][1] < 0.6, `gap at ${spans[i][0]}`)
  }
})
