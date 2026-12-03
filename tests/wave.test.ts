import { test } from 'node:test'
import assert from 'node:assert/strict'
import { waveCenter, ringAt, ease, RINGS, WAVE_MS } from '../src/lib/wave.ts'

// a phone screen
const W = 390
const H = 844

test('waveCenter: the bottom centre of the screen', () => {
  assert.deepEqual(waveCenter(W, H), { x: 195, y: 844 })
  assert.deepEqual(waveCenter(1440, 900), { x: 720, y: 900 })
})

test('ease: smooth slow-down, from 0 to 1 and never going back', () => {
  assert.equal(ease(0), 0)
  assert.ok(Math.abs(ease(1) - 1) < 1e-6)
  assert.ok(ease(0.25) > 0.5) // fast start
  let last = 0
  for (let p = 0.05; p <= 1; p += 0.05) {
    assert.ok(ease(p) >= last)
    last = ease(p)
  }
})

test('ringAt: nothing before a ring starts, nothing after it ends', () => {
  assert.equal(ringAt(0, 1, W, H), null)
  assert.equal(ringAt(WAVE_MS + 1, RINGS - 1, W, H), null)
})

test('ringAt: thin rings that grow from the bottom', () => {
  const early = ringAt(100, 0, W, H)!
  const late = ringAt(800, 0, W, H)!
  assert.ok(early.ry < late.ry)
  assert.ok(late.width <= 2.5)
})

test('ringAt: a ring goes about halfway up the screen, wide and flat like water', () => {
  for (const [w, h] of [
    [W, H],
    [1440, 900],
  ]) {
    let top = 0 // highest point while still clearly visible
    for (let t = 0; t <= WAVE_MS; t += 10) {
      const r = ringAt(t, 0, w, h)
      if (r && r.alpha > 0.2) top = Math.max(top, r.ry)
    }
    assert.ok(top > 0.4 * h && top < 0.6 * h, `reaches ${Math.round((top / h) * 100)}% of ${h}`)
    const r = ringAt(800, 0, w, h)!
    assert.ok(r.rx >= 2.5 * r.ry) // wide and flat
  }
})
