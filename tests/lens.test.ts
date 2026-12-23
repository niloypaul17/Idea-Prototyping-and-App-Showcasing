import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lens } from '../src/lib/lens.ts'

test('no finger: every face at its own size and place', () => {
  for (const f of lens(null, 7, 48)) assert.ok(f.scale === 1 && Math.abs(f.move) < 1e-9)
})
test('the face under the finger is the biggest and the row keeps its width', () => {
  for (const x of [0, 24, 100, 168, 335]) {
    const f = lens(x, 7, 48)
    const at = Math.min(6, Math.floor(x / 48))
    assert.equal(f.findIndex((a) => a.scale === Math.max(...f.map((b) => b.scale))), at)
    assert.ok(Math.abs(f.reduce((a, b) => a + b.scale, 0) - 7) < 1e-9)
    // neighbours never lie on top of each other
    for (let i = 1; i < 7; i++) assert.ok(i * 48 + f[i].move + 24 - ((i - 1) * 48 + f[i - 1].move + 24) >= ((f[i].scale + f[i - 1].scale) * 48) / 2 - 1e-6)
  }
})
