import { test } from 'node:test'
import assert from 'node:assert/strict'
import { safeOrNot } from '../supabase/functions/_shared/games/safe-or-not.ts'
import { SAFETY_BANK } from '../supabase/functions/_shared/games/safe-or-not-bank.ts'

test('bank: about 40 scenarios, both kinds, each with a tip', () => {
  assert.ok(SAFETY_BANK.length >= 36)
  assert.ok(SAFETY_BANK.filter((s) => s.safe).length >= 12)
  assert.ok(SAFETY_BANK.filter((s) => !s.safe).length >= 12)
  for (const s of SAFETY_BANK) assert.ok(s.text.length > 20 && s.tip.length > 10)
})

test('make: 5 different scenarios, the same for the same seed', () => {
  const p = safeOrNot.make(11)
  assert.equal(p.cards.length, 5)
  assert.equal(new Set(p.cards.map((c) => c.text)).size, 5)
  assert.deepEqual(safeOrNot.make(11), p)
})

test('check: exactly 5 true/false answers, anything else is refused', () => {
  const p = safeOrNot.make(3)
  assert.deepEqual(safeOrNot.check(p, [true, false, true, true, false]), [true, false, true, true, false])
  assert.equal(safeOrNot.check(p, [true, false]), null)
  assert.equal(safeOrNot.check(p, [1, 0, 1, 1, 0]), null)
  assert.equal(safeOrNot.check(p, null), null)
  assert.equal(safeOrNot.check(p, 'true'), null)
})

test('score: 2 per right answer; 4 or 5 right is a win', () => {
  const p = safeOrNot.make(5)
  const right = p.cards.map((c) => c.safe)
  const all = safeOrNot.score(p, right)
  assert.equal(all.score, 10)
  assert.equal(all.max, 10)
  assert.ok(all.won)
  const oneWrong = [...right]
  oneWrong[0] = !oneWrong[0]
  assert.equal(safeOrNot.score(p, oneWrong).score, 8)
  assert.ok(safeOrNot.score(p, oneWrong).won)
  const twoWrong = [...oneWrong]
  twoWrong[1] = !twoWrong[1]
  assert.equal(safeOrNot.score(p, twoWrong).won, false)
})
