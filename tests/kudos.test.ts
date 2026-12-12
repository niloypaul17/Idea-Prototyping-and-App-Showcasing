import test from 'node:test'
import assert from 'node:assert/strict'
import { badgesFor, nextStep, STICKER_KEYS, type TrustProgress } from '../src/lib/kudos.ts'

const base: TrustProgress = { level: 1, helps: 2, people_helped: 1, raters: 1, avg_rating: 5, days_here: 5, verified: false, struck: false }

test('nextStep: tells exactly what is missing for Trusted', () => {
  const s = nextStep(base)
  assert.match(s, /3 more helps/)
  assert.match(s, /help 2 more different people/)
  assert.match(s, /2 more ratings from different people/)
  assert.match(s, /9 more days/)
})

test('nextStep: New, Trusted, Guardian and paused', () => {
  assert.match(nextStep({ ...base, level: 0 }), /Help someone once/)
  assert.match(nextStep({ ...base, level: 2 }), /carry items/)
  assert.match(nextStep({ ...base, level: 3 }), /Guardian/)
  assert.match(nextStep({ ...base, struck: true }), /paused/)
})

test('badges follow the numbers', () => {
  const b = badgesFor({ helps: 10, kudos: 0, level: 2, bestStreak: 3 })
  assert.deepEqual(b.filter((x) => x.got).map((x) => x.key), ['first', 'ten', 'trusted'])
})

test('six stickers, matching the database list', () => {
  assert.deepEqual([...STICKER_KEYS].sort(), ['genius', 'kind', 'lifesaver', 'speedy', 'teamwork', 'thanks'])
})
