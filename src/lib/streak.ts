// Helping streak, for the card on the Credits page.
//
// The bonus credits themselves are paid by the database (trigger award_help_bonus, migration
// 20261204100000_streak.sql), whenever someone earns credits for helping:
//   - daily:  from the 3rd day in a row of helping, +1 credit that day (once a day)
//   - weekly: helping on 5 different days of a week (Monday to Sunday), +2 once that week
// This file only works out what to show, from the days you helped ("YYYY-MM-DD", Dhaka time).
// Same rules as the SQL, unit-tested in tests/streak.test.ts.

export const DAILY_FROM = 3 // days in a row before the daily bonus starts
export const WEEKLY_DAYS = 5 // helping days in a week for the weekly bonus

export type StreakSummary = {
  streak: number // days in a row, ending today (or yesterday, if you haven't helped yet today)
  helpedToday: boolean
  dailyBonusNow: boolean // today's help earned (or will earn) the daily bonus
  week: { date: string; helped: boolean; isToday: boolean }[] // Monday to Sunday
  weekCount: number
  daysToWeekly: number // helping days still needed this week (0 = reached)
}

// Day arithmetic on plain "YYYY-MM-DD" strings, in UTC so time zones can't shift them
const toDate = (d: string) => new Date(`${d}T00:00:00Z`)
const fmt = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (d: string, n: number) => {
  const x = toDate(d)
  x.setUTCDate(x.getUTCDate() + n)
  return fmt(x)
}

export function streakSummary(helpDays: string[], today: string): StreakSummary {
  const days = new Set(helpDays)
  const helpedToday = days.has(today)

  let streak = 0
  let d = helpedToday ? today : addDays(today, -1)
  while (days.has(d)) {
    streak++
    d = addDays(d, -1)
  }

  const weekday = (toDate(today).getUTCDay() + 6) % 7 // Monday = 0
  const monday = addDays(today, -weekday)
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i)
    return { date, helped: days.has(date), isToday: date === today }
  })
  const weekCount = week.filter((w) => w.helped).length

  return {
    streak,
    helpedToday,
    dailyBonusNow: helpedToday && streak >= DAILY_FROM,
    week,
    weekCount,
    daysToWeekly: Math.max(0, WEEKLY_DAYS - weekCount),
  }
}

export type HistoryDay = { date: string; helped: boolean; isToday: boolean; future: boolean }
export type StreakHistory = {
  weeks: HistoryDay[][] // oldest week first; each week Monday to Sunday; the last one is this week
  total: number // helping days in these weeks
  best: number // longest run of days in a row in these weeks
}

// The grid on the Credits page: the last `weeks` weeks of helping days, ending with this week.
export function streakHistory(helpDays: string[], today: string, weeks = 12): StreakHistory {
  const days = new Set(helpDays)
  const weekday = (toDate(today).getUTCDay() + 6) % 7 // Monday = 0
  const first = addDays(today, -weekday - 7 * (weeks - 1)) // Monday of the oldest week

  const grid: HistoryDay[][] = []
  let total = 0
  let best = 0
  let run = 0
  for (let w = 0; w < weeks; w++) {
    const week: HistoryDay[] = []
    for (let i = 0; i < 7; i++) {
      const date = addDays(first, w * 7 + i)
      const future = date > today // "YYYY-MM-DD" strings sort like dates
      const helped = !future && days.has(date)
      if (helped) {
        total++
        run++
        best = Math.max(best, run)
      } else {
        run = 0
      }
      week.push({ date, helped, isToday: date === today, future })
    }
    grid.push(week)
  }
  return { weeks: grid, total, best }
}

// Today's date in Dhaka (UTC+6, no daylight saving), as "YYYY-MM-DD"
export const dhakaDay = (at: Date | string = new Date()) =>
  fmt(new Date(new Date(at).getTime() + 6 * 3600_000))
