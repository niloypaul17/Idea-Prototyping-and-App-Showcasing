import { test } from 'node:test'
import assert from 'node:assert/strict'
import { waveCenter, ringAt, RINGS, WAVE_MS } from '../src/lib/wave.ts'

// a phone screen
const W = 390
const H = 844

test('waveCenter: the middle of the AI panel, near the bottom', () => {
  const c = waveCenter(W, H)
  assert.equal(c.x, 195)
  // panel: 12 px above the bottom, 27% of the height (220-300 px) tall -> centre 12 + 114 px up
  assert.ok(Math.abs(c.y - (844 - 12 - 0.135 * 844)) < 0.5)
  // a short screen keeps the panel at 220 px
  assert.equal(waveCenter(390, 600).y, 600 - 12 - 110)
})

test('ringAt: nothing before a ring starts, nothing after it ends', () => {
  assert.equal(ringAt(0, 1, W, H), null) // ring 1 starts 100 ms in
  assert.equal(ringAt(WAVE_MS + 1, RINGS - 1, W, H), null)
})

test('ringAt: rings grow from the centre and get thicker as they travel', () => {
  const early = ringAt(100, 0, W, H)!
  const late = ringAt(900, 0, W, H)!
  assert.ok(early.ry < late.ry)
  assert.ok(early.rx < late.rx)
  assert.ok(early.width < late.width)
  assert.ok(late.width >= 5)
})

test('ringAt: every ring has passed the top corners before it fades out', () => {
  const c = waveCenter(W, H)
  for (const i of [0, 1, 2, 3]) {
    // find when the ring reaches the top corners, then check it is still clearly visible
    let reached = -1
    for (let t = 0; t <= WAVE_MS; t += 10) {
      const r = ringAt(t, i, W, H)
      if (r && (c.x / r.rx) ** 2 + (c.y / r.ry) ** 2 <= 1) {
        reached = t
        break
      }
    }
    assert.ok(reached > 0, `ring ${i} reaches the top`)
    assert.ok(ringAt(reached, i, W, H)!.alpha > 0.3, `ring ${i} is still visible at the top`)
  }
})

test('ringAt: the same on a laptop screen', () => {
  const c = waveCenter(1440, 900)
  let reached = false
  for (let t = 0; t <= WAVE_MS && !reached; t += 10) {
    const r = ringAt(t, 0, 1440, 900)
    reached = !!r && r.alpha > 0.3 && (c.x / r.rx) ** 2 + (c.y / r.ry) ** 2 <= 1
  }
  assert.ok(reached)
})
