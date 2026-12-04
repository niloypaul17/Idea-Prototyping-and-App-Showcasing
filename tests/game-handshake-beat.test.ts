import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handshakeBeat, judgeTaps } from '../supabase/functions/_shared/games/handshake-beat.ts'

test('make: 20 beats that get faster (gaps from about 900 ms down to about 450 ms)', () => {
  const p = handshakeBeat.make(6)
  assert.equal(p.beats.length, 20)
  const gaps = p.beats.slice(1).map((b, i) => b - p.beats[i])
  assert.ok(gaps.every((g) => g >= 380 && g <= 980), gaps.join(','))
  assert.ok(gaps[0] > gaps[gaps.length - 1])
  assert.deepEqual(handshakeBeat.make(6), p)
})

test('judgeTaps: within 60 ms is perfect, within 140 ms good, else a miss; a tap counts once', () => {
  const beats = [1000, 2000, 3000]
  assert.deepEqual(judgeTaps(beats, [1010, 2100, 3300]), { perfect: 1, good: 1, miss: 1 })
  assert.deepEqual(judgeTaps(beats, [1000]), { perfect: 1, good: 0, miss: 2 })
  assert.deepEqual(judgeTaps(beats, []), { perfect: 0, good: 0, miss: 3 })
})

test('check: up to 40 increasing tap times inside the song; robot-exact taps are refused', () => {
  const p = handshakeBeat.make(6)
  const human = p.beats.map((b, i) => b + (i % 2 ? 23 : -17))
  assert.deepEqual(handshakeBeat.check(p, human), human)
  assert.equal(handshakeBeat.check(p, Array(41).fill(0).map((_, i) => i * 100)), null)
  assert.equal(handshakeBeat.check(p, [500, 400]), null)
  assert.equal(handshakeBeat.check(p, [-5]), null)
  assert.equal(handshakeBeat.check(p, p.beats), null, 'every tap exactly on the beat is not a person')
  assert.equal(handshakeBeat.check(p, 'tap'), null)
})

test('score: near-perfect taps win with 10; 13 hits is not a win', () => {
  const p = handshakeBeat.make(6)
  const human = p.beats.map((b, i) => b + (i % 2 ? 23 : -17))
  const r = handshakeBeat.score(p, human)
  assert.equal(r.score, 10)
  assert.ok(r.won)
  const thirteen = handshakeBeat.score(p, human.slice(0, 13))
  assert.equal(thirteen.won, false)
  assert.equal(thirteen.score, 7)
})
