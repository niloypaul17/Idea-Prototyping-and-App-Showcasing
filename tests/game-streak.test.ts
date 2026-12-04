import { test } from 'node:test'
import assert from 'node:assert/strict'
import { badgeLabel, daysToCredit, gameWeek, nextMilestone } from '../src/lib/gameStreak.ts'

test('gameWeek: Monday to Sunday of this week, marking won days and today', () => {
  // Sat 5 Dec 2026; won Thu 3 and Sat 5
  const w = gameWeek(['2026-12-03', '2026-12-05', '2026-11-20'], '2026-12-05')
  assert.equal(w.length, 7)
  assert.equal(w[0].date, '2026-11-30')
  assert.deepEqual(w.map((d) => d.won), [false, false, false, true, false, true, false])
  assert.equal(w.findIndex((d) => d.isToday), 5)
})

test('nextMilestone: the next of 3, 7, 14, 30 days with its bonus points', () => {
  assert.deepEqual(nextMilestone(0), { days: 3, points: 10 })
  assert.deepEqual(nextMilestone(3), { days: 7, points: 25 })
  assert.deepEqual(nextMilestone(13), { days: 14, points: 50 })
  assert.deepEqual(nextMilestone(29), { days: 30, points: 100 })
  assert.equal(nextMilestone(30), null)
})

test('daysToCredit: game days still needed for the next +1 credit (every 7 in a row)', () => {
  assert.equal(daysToCredit(0), 7)
  assert.equal(daysToCredit(5), 2)
  assert.equal(daysToCredit(7), 7)
  assert.equal(daysToCredit(13), 1)
})

test('badgeLabel: readable names for every badge', () => {
  assert.equal(badgeLabel('first_win'), 'First win')
  assert.equal(badgeLabel('streak_7'), '7 days in a row')
  assert.equal(badgeLabel('full_house'), 'Full house')
  assert.equal(badgeLabel('master_relay-rush'), 'Relay Rush master')
})
