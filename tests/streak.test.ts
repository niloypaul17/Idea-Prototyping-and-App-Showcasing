import { test } from 'node:test'
import assert from 'node:assert/strict'
import { streakHistory, streakSummary } from '../src/lib/streak.ts'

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
  const s = streakSummary(
    ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'],
    today,
  )
  assert.equal(s.streak, 5)
  assert.equal(s.weekCount, 4) // Mon 30 Nov to Thu 3 Dec; Sun 29 Nov was last week
  assert.equal(s.daysToWeekly, 1)
})

test('5 helping days in the week reach the weekly bonus', () => {
  const s = streakSummary(
    ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'],
    '2026-12-05',
  )
  assert.equal(s.weekCount, 5)
  assert.equal(s.daysToWeekly, 0)
})

test('duplicate days count once', () => {
  const s = streakSummary(['2026-12-03', '2026-12-03'], today)
  assert.equal(s.streak, 1)
  assert.equal(s.weekCount, 1)
})

// ---- streak history (the grid on the Credits page) ----

test('history: one column per week, Monday to Sunday, the last column is this week', () => {
  const h = streakHistory([], today, 12)
  assert.equal(h.weeks.length, 12)
  assert.equal(h.weeks[11][0].date, '2026-11-30') // this week's Monday
  assert.equal(h.weeks[0][0].date, '2026-09-14') // 11 weeks earlier
  assert.equal(h.weeks[11][3].isToday, true)
  assert.equal(h.weeks[11][4].future, true) // Friday has not come yet
  assert.equal(h.total, 0)
  assert.equal(h.best, 0)
})

test('history: marks helped days, counts them and finds the best run', () => {
  const days = [
    '2026-11-02',
    '2026-11-03',
    '2026-11-04',
    '2026-11-05', // 4 in a row
    '2026-11-20',
    '2026-12-02',
    '2026-12-03',
    '2026-12-03', // the same day twice counts once
    '2026-01-01', // outside the 12 weeks: not counted
  ]
  const h = streakHistory(days, today, 12)
  assert.equal(h.total, 7)
  assert.equal(h.best, 4)
  const thisWeek = h.weeks[11]
  assert.equal(thisWeek[2].helped, true) // Wednesday 2 Dec
  assert.equal(thisWeek[0].helped, false)
})

// One streak (owner, 7 Dec): a day counts if you helped OR won a daily game. Only helping days count
// toward the weekly +2, and the daily +1 needs a help today.
test('one streak: game days and helping days both count', () => {
  const today = '2026-12-03' // Thursday
  const s = streakSummary(['2026-12-03'], today, ['2026-12-01', '2026-12-02'])
  assert.equal(s.streak, 3)
  assert.equal(s.dailyBonusNow, true) // helped today, 3 days in a row
  assert.equal(s.weekCount, 1) // only the helping day counts for the weekly bonus
  assert.deepEqual(
    s.week.filter((d) => d.active).map((d) => d.date),
    ['2026-12-01', '2026-12-02', '2026-12-03'],
  )
})

test('one streak: games alone keep the streak but never earn the daily +1', () => {
  const today = '2026-12-03'
  const s = streakSummary([], today, ['2026-12-01', '2026-12-02', '2026-12-03'])
  assert.equal(s.streak, 3)
  assert.equal(s.activeToday, true)
  assert.equal(s.helpedToday, false)
  assert.equal(s.dailyBonusNow, false)
})
