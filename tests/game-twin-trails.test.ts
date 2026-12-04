import { test } from 'node:test'
import assert from 'node:assert/strict'
import { twinTrails } from '../supabase/functions/_shared/games/twin-trails.ts'

// the perfect player: flip each pair together, in order
const perfect = (p: ReturnType<typeof twinTrails.make>) => {
  const flips: number[] = []
  for (let k = 0; k < 6; k++) {
    const idx = p.cards.map((c, i) => (c.pair === k ? i : -1)).filter((i) => i >= 0)
    flips.push(...idx)
  }
  return flips
}

test('make: 12 cards in 6 pairs, two pairs are near-misses (same places, other time)', () => {
  const p = twinTrails.make(4)
  assert.equal(p.cards.length, 12)
  for (let k = 0; k < 6; k++) assert.equal(p.cards.filter((c) => c.pair === k).length, 2)
  const label = (c: (typeof p.cards)[number]) => `${c.from}>${c.to}`
  const pairs = [...new Set(p.cards.map((c) => c.pair))].map((k) => p.cards.find((c) => c.pair === k)!)
  const sameRoute = pairs.filter((a) => pairs.some((b) => b !== a && label(b) === label(a) && b.time !== a.time))
  assert.ok(sameRoute.length >= 2, 'near-miss pairs exist')
  assert.deepEqual(twinTrails.make(4), p)
})

test('check: an even list of card numbers in range, at most 120 flips', () => {
  const p = twinTrails.make(1)
  assert.deepEqual(twinTrails.check(p, [0, 1]), [0, 1])
  assert.equal(twinTrails.check(p, [0]), null)
  assert.equal(twinTrails.check(p, [0, 12]), null)
  assert.equal(twinTrails.check(p, [0, 0]), null)
  assert.equal(twinTrails.check(p, Array(122).fill(0).map((_, i) => i % 2)), null)
  assert.equal(twinTrails.check(p, 'flip'), null)
})

test('score: all pairs in 6 turns is a perfect 10 and a win', () => {
  const p = twinTrails.make(9)
  const r = twinTrails.score(p, perfect(p))
  assert.equal(r.score, 10)
  assert.ok(r.won)
})

test('score: extra turns cost a point each (not below 1); unfinished is no win', () => {
  const p = twinTrails.make(9)
  const pf = perfect(p)
  // two wasted turns first: flip a card of pair 0 with a card of pair 1, twice
  const a = p.cards.findIndex((c) => c.pair === 0)
  const b = p.cards.findIndex((c) => c.pair === 1)
  const r = twinTrails.score(p, [a, b, a, b, ...pf])
  assert.equal(r.score, 8)
  assert.ok(r.won)
  const unfinished = twinTrails.score(p, pf.slice(0, 6))
  assert.equal(unfinished.won, false)
  assert.ok(unfinished.score < 8)
})

test('score: flipping an already matched card is not allowed', () => {
  const p = twinTrails.make(9)
  const pf = perfect(p)
  assert.equal(twinTrails.check(p, [...pf.slice(0, 2), pf[0], pf[2]]), null)
})
