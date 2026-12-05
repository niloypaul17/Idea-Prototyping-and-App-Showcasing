// Anti-cheat rules for the minigames (owner, 6 Dec: options 1, 2, 4 and 5).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handshakeBeat, tooPerfect, realTimeOk } from '../supabase/functions/_shared/games/handshake-beat.ts'
import { safeOrNot, publicSafe } from '../supabase/functions/_shared/games/safe-or-not.ts'
import { dailySeed, lockAnswer, practiceSeedOk } from '../supabase/functions/_shared/games/core.ts'

test('tooPerfect: 10+ hits whose offsets hardly vary (spread under 5 ms) are a script', () => {
  const p = handshakeBeat.make(6)
  const bot = p.beats.map((b) => b + 7) // always 7 ms late: spread 0
  assert.equal(tooPerfect(p.beats, bot), true)
  const jitterBot = p.beats.map((b, i) => b + 7 + (i % 3) - 1) // spread under 1 ms
  assert.equal(tooPerfect(p.beats, jitterBot), true)
  const human = p.beats.map((b, i) => b + [12, -30, 45, -8, 20][i % 5])
  assert.equal(tooPerfect(p.beats, human), false)
  assert.equal(tooPerfect(p.beats, p.beats.slice(0, 9).map((b) => b + 7)), false, 'fewer than 10 hits: no judgement')
})

test('check refuses too-perfect taps', () => {
  const p = handshakeBeat.make(6)
  assert.equal(handshakeBeat.check(p, p.beats.map((b) => b + 7)), null)
})

test('realTimeOk: the song must really have been played (from start to submit)', () => {
  const p = handshakeBeat.make(6)
  assert.equal(realTimeOk(p, p.endMs + 400), true)
  assert.equal(realTimeOk(p, p.endMs - 900), true, 'a little clock slack is fine')
  assert.equal(realTimeOk(p, 2000), false, 'sent 2 s after start: impossible')
  assert.equal(realTimeOk(p, 20 * 60_000), false, 'started more than 15 min before')
})

test('publicSafe: the app gets the situations without answers or tips', () => {
  const p = safeOrNot.make(42)
  const pub = publicSafe(p)
  assert.equal(pub.cards.length, 5)
  for (const [i, c] of pub.cards.entries()) {
    assert.deepEqual(Object.keys(c), ['text'])
    assert.equal(c.text, p.cards[i].text)
  }
  assert.ok(!JSON.stringify(pub).includes('"safe"') && !JSON.stringify(pub).includes('"tip"'))
})

test('practiceSeedOk: a practice puzzle may never be the scored daily puzzle', () => {
  const day = '2026-12-06'
  assert.equal(practiceSeedOk('safe-or-not', dailySeed('safe-or-not', day), day), false)
  assert.equal(practiceSeedOk('safe-or-not', 12345, day), true)
  assert.equal(practiceSeedOk('safe-or-not', -1, day), false)
  assert.equal(practiceSeedOk('safe-or-not', 1.5, day), false)
})

test('lockAnswer: answers are saved in order; a revealed answer can never change', () => {
  assert.deepEqual(lockAnswer([], 0, true), [true])
  assert.deepEqual(lockAnswer([true], 1, false), [true, false])
  assert.equal(lockAnswer([true], 0, false), null, 'changing an answer after its reveal is refused')
  assert.deepEqual(lockAnswer([true], 0, true), [true], 'sending the same answer again is fine')
  assert.equal(lockAnswer([true], 2, false), null, 'no skipping ahead')
  assert.equal(lockAnswer([], -1, true), null)
})
