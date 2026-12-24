// Haatmilao AI: the light round the screen, and the first questions.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { edgeRun, type Bar } from '../src/lib/edge.ts'
import { startersFor } from '../src/lib/starters.ts'

const W = 375, H = 812
const px = (b: Bar) => b.size * (b.side === 'top' || b.side === 'bottom' ? W : H)
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`)

test('it starts at the edge nearest the button', () => {
  assert.equal(edgeRun(320, 30, W, H)[0].side, 'top') // the AI button in the phone's top bar
  assert.equal(edgeRun(120, 746, 1440, 800)[0].side, 'bottom') // the one in the side bar
  assert.equal(edgeRun(5, 400, W, H)[0].side, 'left')
  assert.equal(edgeRun(370, 400, W, H)[0].side, 'right')
})

test('both ways together go once round, and end at the same time', () => {
  for (const [x, y] of [[320, 30], [0, 0], [375, 812], [187, 811], [-20, 900]]) {
    const bars = edgeRun(x, y, W, H)
    close(bars.reduce((n, b) => n + px(b), 0) / (2 * (W + H)), 1)
    close(Math.max(...bars.map((b) => b.delay + b.time)), 1)
    for (const side of ['top', 'right', 'bottom', 'left']) close(bars.filter((b) => b.side === side).reduce((n, b) => n + b.size, 0), 1)
    for (const b of bars) assert.ok(b.from > -0.001 && b.from + b.size < 1.001 && b.time > 0)
  }
})

test('the two first bars leave the button in opposite directions', () => {
  const [a, b] = edgeRun(300, 10, W, H).filter((x) => x.delay === 0)
  close(a.from, 300 / W) // to the right, from the button
  assert.equal(a.back, false)
  close(b.from + b.size, 300 / W) // to the left, up to the button
  assert.equal(b.back, true)
})

test('the first questions fit the page', () => {
  const labels = (path: string) => startersFor(path).map((s) => s.label)
  assert.ok(labels('/games/mine').includes('How do I upload a game?'))
  assert.ok(labels('/events/123').includes('Message my tour group'))
  assert.deepEqual(startersFor('/'), startersFor('/about'))
})
