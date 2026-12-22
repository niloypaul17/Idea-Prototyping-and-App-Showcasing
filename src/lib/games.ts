// Talking to the server about games. The browser sends only answers; the `games` Edge Function scores
// them (supabase/functions/games). Points, badges, the streak and the leaderboard come from the database
// (migration 20261208090000_games.sql).
import { dbText } from './dbText'
import { supabase } from './supabase'
import type { GameId, GameResult } from '../../supabase/functions/_shared/games/core.ts'
import type { PublicSafePuzzle } from '../../supabase/functions/_shared/games/safe-or-not-rules.ts'

export type StoredPlay = { score: number; max: number; won: boolean; points: number }
export type SubmitResult = {
  day: string
  result: GameResult
  play: StoredPlay // on a repeat: the play stored earlier today (the one that counts)
  repeat: boolean
  points: number
  streak: number
  new_badges: string[]
  credit: number
}

export type PlayToday = { game: GameId; score: number; max: number; won: boolean; points: number }
export type GameSummary = {
  today: string
  streak: number
  won_days: string[]
  streak_days?: string[] // days that count for the one streak (a win or a help); older database: missing
  points_today: number
  points_week: number
  plays_today: PlayToday[]
  badges: { badge: string; earned_at: string }[]
  last_credit_day: string | null
}
export type BoardRow = { user_id: string; first_name: string; points: number; place: number }

// an error from the games function, with its HTTP status (409 = a new day started while playing)
export class GameError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

// the function's own { error } message if there is one
async function messageOf(error: unknown, fallback: string) {
  try {
    const body = await (error as { context?: Response }).context?.json()
    if (body?.error) return dbText(String(body.error))
  } catch {
    /* keep the fallback */
  }
  return fallback
}

// one call to the games function; its error message and status become a GameError
async function callGames<T>(body: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke('games', { body })
  if (error) {
    const status = (error as { context?: Response }).context?.status
    throw new GameError(await messageOf(error, fallback), status)
  }
  return data as T
}

// `day` = the Dhaka day whose puzzle was shown; the server refuses it (409) if midnight passed meanwhile
export const submitGame = (game: GameId, answer: unknown, day: string) =>
  callGames<SubmitResult>(
    { game, answer, day },
    'Could not save your play. Check your connection and try again.',
  )

// Anti-cheat (owner, 6 Dec). Safe or Not? cards without answers; practice = a random puzzle (with its seed).
export const loadSafePuzzle = (practice: boolean) =>
  callGames<{ day: string; seed: number | null; puzzle: PublicSafePuzzle }>(
    { op: 'puzzle', game: 'safe-or-not', practice },
    'Could not load the cards. Check your connection and try again.',
  )

// Save one round's answer (today's play) and get what to show; `seed` only for practice (nothing saved)
export const revealRound = (
  game: GameId,
  index: number,
  answer: unknown,
  day: string,
  seed?: number | null,
) =>
  callGames<{ reveal: unknown }>(
    { op: 'reveal', game, index, answer, day, ...(seed != null ? { seed } : {}) },
    'Could not check your answer. Try again.',
  ).then((r) => r.reveal)

// Handshake Beat: the server notes when today's scored play starts
export const startPlay = (game: GameId, day: string) =>
  callGames<{ ok: boolean }>(
    { op: 'start', game, day },
    'Could not start. Check your connection and try again.',
  ).then(() => undefined)

export async function loadSummary(): Promise<GameSummary | null> {
  const { data, error } = await supabase.rpc('my_game_summary')
  if (error) throw error
  return data as GameSummary | null
}

export async function loadLeaderboard(circleId: string): Promise<BoardRow[]> {
  const { data, error } = await supabase.rpc('game_leaderboard', { p_circle: circleId })
  if (error) throw error
  return (data ?? []) as BoardRow[]
}

// +2 points for the first visit of the day (the database pays it once a day). Asked at most once per
// day per browser, so it costs nothing on later visits.
export async function checkInToday(userId: string) {
  const key = `hm-checkin-${userId}`
  const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10) // Dhaka date
  if (localStorage.getItem(key) === today) return 0
  const { data, error } = await supabase.rpc('daily_checkin')
  if (error) return 0
  localStorage.setItem(key, today)
  return (data as number) ?? 0
}
