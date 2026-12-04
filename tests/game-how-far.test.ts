import { test } from 'node:test'
import assert from 'node:assert/strict'
import { howFar, kmBetween } from '../supabase/functions/_shared/games/how-far.ts'
import { DHAKA_PLACES } from '../supabase/functions/_shared/games/dhaka-places.ts'

test('places: about 30 Dhaka places, all inside the city', () => {
  assert.ok(DHAKA_PLACES.length >= 25)
  for (const p of DHAKA_PLACES) {
    assert.ok(p.lat > 23.65 && p.lat < 23.92, p.name)
    assert.ok(p.lng > 90.3 && p.lng < 90.5, p.name)
  }
  assert.equal(new Set(DHAKA_PLACES.map((p) => p.name)).size, DHAKA_PLACES.length)
})

test('kmBetween: straight-line distance (1 degree of latitude is about 111 km)', () => {
  const d = kmBetween({ lat: 23.7, lng: 90.4 }, { lat: 23.8, lng: 90.4 })
  assert.ok(Math.abs(d - 11.12) < 0.05, String(d))
})

test('make: 5 rounds, each two different places 2 to 20 km apart; same seed, same rounds', () => {
  const p = howFar.make(21)
  assert.equal(p.rounds.length, 5)
  for (const r of p.rounds) {
    assert.notEqual(r.a.name, r.b.name)
    assert.ok(r.km >= 2 && r.km <= 20, String(r.km))
  }
  assert.deepEqual(howFar.make(21), p)
})

test('check: five guesses between 0 and 40 km', () => {
  const p = howFar.make(2)
  assert.deepEqual(howFar.check(p, [1, 2, 3, 4, 5.5]), [1, 2, 3, 4, 5.5])
  assert.equal(howFar.check(p, [1, 2, 3, 4]), null)
  assert.equal(howFar.check(p, [1, 2, 3, 4, 41]), null)
  assert.equal(howFar.check(p, [1, 2, 3, 4, -1]), null)
  assert.equal(howFar.check(p, ['1', 2, 3, 4, 5]), null)
})

test('score: exact guesses score 10 and win; half off scores 0; a quarter off is still a win', () => {
  const p = howFar.make(8)
  const exact = p.rounds.map((r) => r.km)
  assert.deepEqual(howFar.score(p, exact), { score: 10, max: 10, won: true, detail: 'Off by 0% on average' })
  const half = p.rounds.map((r) => r.km * 1.5)
  assert.equal(howFar.score(p, half).score, 0)
  assert.equal(howFar.score(p, half).won, false)
  const quarter = p.rounds.map((r) => r.km * 0.75)
  assert.equal(howFar.score(p, quarter).won, true)
  assert.equal(howFar.score(p, quarter).score, 5)
})
