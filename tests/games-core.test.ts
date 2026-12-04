import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  GAME_IDS,
  dailySeed,
  dhakaDay,
  hashSeed,
  pick,
  playPoints,
  rng,
  shuffle,
} from '../supabase/functions/_shared/games/core.ts'

test('GAME_IDS: the six games', () => {
  assert.deepEqual(GAME_IDS, [
    'relay-rush',
    'twin-trails',
    'spare-dash',
    'safe-or-not',
    'how-far',
    'handshake-beat',
  ])
})

test('rng: the same seed gives the same numbers, all in [0, 1)', () => {
  const a = rng(42)
  const b = rng(42)
  const xs = Array.from({ length: 50 }, () => a())
  assert.deepEqual(xs, Array.from({ length: 50 }, () => b()))
  for (const x of xs) assert.ok(x >= 0 && x < 1)
  assert.notDeepEqual(xs.slice(0, 5), Array.from({ length: 5 }, rng(43)))
})

test('hashSeed: stable, and different text gives a different seed', () => {
  assert.equal(hashSeed('abc'), hashSeed('abc'))
  assert.notEqual(hashSeed('abc'), hashSeed('abd'))
  assert.ok(Number.isInteger(hashSeed('x')) && hashSeed('x') >= 0)
})

test('dailySeed: one puzzle per game per day', () => {
  assert.equal(dailySeed('how-far', '2026-12-05'), dailySeed('how-far', '2026-12-05'))
  assert.notEqual(dailySeed('how-far', '2026-12-05'), dailySeed('how-far', '2026-12-06'))
  assert.notEqual(dailySeed('how-far', '2026-12-05'), dailySeed('relay-rush', '2026-12-05'))
})

test('dhakaDay: the date in Dhaka (UTC+6)', () => {
  assert.equal(dhakaDay(new Date('2026-12-04T18:30:00Z')), '2026-12-05')
  assert.equal(dhakaDay(new Date('2026-12-04T17:59:00Z')), '2026-12-04')
})

test('pick and shuffle: deterministic, shuffle keeps every item and leaves the input alone', () => {
  const list = [1, 2, 3, 4, 5, 6]
  const s = shuffle(rng(7), list)
  assert.deepEqual([...s].sort(), list)
  assert.deepEqual(list, [1, 2, 3, 4, 5, 6])
  assert.deepEqual(shuffle(rng(7), list), s)
  assert.equal(pick(rng(7), list), pick(rng(7), list))
})

test('playPoints: up to 10 from the score, +5 for a win, never more than 15', () => {
  assert.equal(playPoints({ score: 5, max: 10, won: true, detail: '' }), 10)
  assert.equal(playPoints({ score: 10, max: 10, won: true, detail: '' }), 15)
  assert.equal(playPoints({ score: 0, max: 10, won: false, detail: '' }), 0)
  assert.equal(playPoints({ score: 30, max: 10, won: true, detail: '' }), 15)
  assert.equal(playPoints({ score: 7, max: 20, won: false, detail: '' }), 4)
})
