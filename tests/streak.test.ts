import { test } from 'node:test'
import assert from 'node:assert/strict'
import { streakSummary } from '../src/lib/streak.ts'

// Thu 3 Dec 2026; that week runs Mon 30 Nov to Sun 6 Dec
const today = '2026-12-03'

test('no helping yet: streak 0, empty week', () => {
  const s = streakSummary([], today)
  assert.equal(s.streak, 0)
  assert.equal(s.weekCount, 0)
  assert.equal(s.week.length, 7)
  assert.equal(s.week[0].date, '2026-11-30') // weeks start on Monday, like Postgres date_trunc('week')
  assert.equal(s.week[3].isToday, true)
})

test('streak counts days in a row ending today', () => {
  const s = streakSummary(['2026-12-01', '2026-12-02', '2026-12-03'], today)
  assert.equal(s.streak, 3)
  assert.equal(s.dailyBonusNow, true) // 3rd day in a row earns the daily bonus
})

test('a streak that ended yesterday is still alive today', () => {
  const s = streakSummary(['2026-12-01', '2026-12-02'], today)
  assert.equal(s.streak, 2)
  assert.equal(s.helpedToday, false)
  assert.equal(s.dailyBonusNow, false)
})

test('a gap breaks the streak', () => {
  const s = streakSummary(['2026-11-29', '2026-11-30', '2026-12-03'], today)
  assert.equal(s.streak, 1)
})

test('streak crosses into last week; week only counts this week', () => {
  const s = streakSummary(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'], today)
  assert.equal(s.streak, 5)
  assert.equal(s.weekCount, 4) // Mon 30 Nov to Thu 3 Dec; Sun 29 Nov was last week
  assert.equal(s.daysToWeekly, 1)
})

test('5 helping days in the week reach the weekly bonus', () => {
  const s = streakSummary(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'], '2026-12-05')
  assert.equal(s.weekCount, 5)
  assert.equal(s.daysToWeekly, 0)
})

test('duplicate days count once', () => {
  const s = streakSummary(['2026-12-03', '2026-12-03'], today)
  assert.equal(s.streak, 1)
  assert.equal(s.weekCount, 1)
})
