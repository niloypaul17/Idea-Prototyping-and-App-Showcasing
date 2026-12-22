// The streak's game side, for the Games page (one streak for games and helping since 7 Dec). The database works out and pays the real thing
// (record_game_play, migration 20261208090000_games.sql); this file only works out what to show.
// A streak day = a Dhaka day on which you won at least one daily game or helped someone
// (migration 20261210090000_one_streak.sql). Tested in tests/game-streak.test.ts.

import { t } from './i18n.ts'

// game names, also used by badges
export const GAME_TITLES: Record<string, string> = {
  'relay-rush': 'Relay Rush',
  'twin-trails': 'Twin Trails',
  'spare-dash': 'Spare Minutes Dash',
  'safe-or-not': 'Safe or Not?',
  'how-far': 'How Far?',
  'handshake-beat': 'Handshake Beat',
}

export const MILESTONES = [
  { days: 3, points: 10 },
  { days: 7, points: 25 },
  { days: 14, points: 50 },
  { days: 30, points: 100 },
]
export const CREDIT_EVERY = 7 // +1 credit for every 7 game days in a row

const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}

// Monday to Sunday of today's week
export function gameWeek(wonDays: string[], today: string) {
  const won = new Set(wonDays)
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7 // Monday = 0
  const monday = addDays(today, -weekday)
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i)
    return { date, won: won.has(date), isToday: date === today }
  })
}

export const nextMilestone = (streak: number) => MILESTONES.find((m) => m.days > streak) ?? null
export const daysToCredit = (streak: number) => CREDIT_EVERY - (streak % CREDIT_EVERY)

export function badgeLabel(badge: string): string {
  if (badge === 'first_win') return t('First win')
  if (badge === 'full_house') return t('Full house')
  if (badge.startsWith('streak_')) return t('{n} days in a row', { n: Number(badge.slice(7)) })
  if (badge.startsWith('master_')) return t('{game} master', { game: t(GAME_TITLES[badge.slice(7)] ?? 'Game') })
  return badge
}

// what each badge is for (shown under locked badges)
export function badgeHint(badge: string): string {
  if (badge === 'first_win') return t('Win any daily game')
  if (badge === 'full_house') return t('Win all six games in one day')
  if (badge.startsWith('streak_')) return t('Keep your streak {n} days, then win a game', { n: Number(badge.slice(7)) })
  if (badge.startsWith('master_')) return t('Win {game} on 5 days', { game: t(GAME_TITLES[badge.slice(7)] ?? 'it') })
  return ''
}

export const ALL_BADGES = [
  'first_win',
  'streak_3',
  'streak_7',
  'streak_14',
  'streak_30',
  ...Object.keys(GAME_TITLES).map((g) => `master_${g}`),
  'full_house',
]
