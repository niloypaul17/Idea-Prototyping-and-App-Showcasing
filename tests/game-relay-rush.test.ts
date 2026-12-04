import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bestChain,
  relayRush,
  runChain,
  type RushPuzzle,
} from '../supabase/functions/_shared/games/relay-rush.ts'

// A tiny hand-made city: the parcel starts at place 0 and must reach place 3.
const pl = (id: number, x: number) => ({ id, name: `P${id}`, x, y: 50 })
const city: RushPuzzle = {
  places: [pl(0, 10), pl(1, 30), pl(2, 50), pl(3, 70)],
  from: 0,
  to: 3,
  riders: [
    { id: 0, name: 'Rafi', path: [0, 1], times: [0, 5] },
    { id: 1, name: 'Mitu', path: [1, 3], times: [6, 12] }, // 0 -> 1 -> 3: 2 hops, arrives 12
    { id: 2, name: 'Arif', path: [1, 2], times: [7, 10] },
    { id: 3, name: 'Sadia', path: [2, 3], times: [11, 15] }, // 0 -> 1 -> 2 -> 3: 3 hops, arrives 15
    { id: 4, name: 'Tanvir', path: [1, 3], times: [3, 8] }, // passes 1 before the parcel is there
    { id: 5, name: 'Nusrat', path: [2, 0], times: [0, 4] }, // going the wrong way
  ],
}

test('runChain: a chain delivers when each rider passes the hand-over after the parcel is there', () => {
  assert.deepEqual(runChain(city, [0, 1]), { ok: true, arrive: 12, drops: [1, 3] })
  assert.deepEqual(runChain(city, [0, 2, 3]), { ok: true, arrive: 15, drops: [1, 2, 3] })
  assert.equal(runChain(city, [0, 4]).ok, false, 'Tanvir passed before the parcel arrived')
  assert.equal(runChain(city, [5]).ok, false, 'wrong direction')
  assert.equal(runChain(city, [1]).ok, false, 'Mitu never passes the start')
})

test('bestChain: fewest hops first, then the earliest arrival', () => {
  assert.deepEqual(bestChain(city), { riders: [0, 1], arrive: 12 })
})

test('score: the best chain 10, one extra hop and 3 minutes later 8, a broken chain 0 and no win', () => {
  assert.equal(relayRush.score(city, [0, 1]).score, 10)
  assert.ok(relayRush.score(city, [0, 1]).won)
  assert.equal(relayRush.score(city, [0, 2, 3]).score, 8)
  assert.ok(relayRush.score(city, [0, 2, 3]).won)
  assert.deepEqual(
    { score: relayRush.score(city, [0, 4]).score, won: relayRush.score(city, [0, 4]).won },
    { score: 0, won: false },
  )
})

test('check: 1 to 4 different riders that exist', () => {
  assert.deepEqual(relayRush.check(city, [0, 1]), [0, 1])
  assert.equal(relayRush.check(city, []), null)
  assert.equal(relayRush.check(city, [0, 0]), null)
  assert.equal(relayRush.check(city, [0, 1, 2, 3, 4]), null)
  assert.equal(relayRush.check(city, [9]), null)
  assert.equal(relayRush.check(city, 'go'), null)
})

test('make: 8 places, 6 riders, a puzzle that needs 2 or 3 hops at best; same seed, same city', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const p = relayRush.make(seed)
    assert.equal(p.places.length, 8)
    assert.equal(p.riders.length, 6)
    assert.notEqual(p.from, p.to)
    const best = bestChain(p)
    assert.ok(best, `seed ${seed} has a chain`)
    assert.ok(best!.riders.length >= 2 && best!.riders.length <= 3, `seed ${seed}: ${best!.riders.length} hops`)
    for (const r of p.riders) for (let i = 1; i < r.times.length; i++) assert.ok(r.times[i] > r.times[i - 1])
    for (const r of p.riders) assert.ok(r.times[0] >= 0, `seed ${seed}: ${r.name} starts at minute ${r.times[0]}`)
  }
  assert.deepEqual(relayRush.make(7), relayRush.make(7))
})
