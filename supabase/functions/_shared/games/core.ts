// Shared pieces for the minigames. Used by the app (the game screens) and by the `games` Edge Function
// (which rebuilds the day's puzzle and scores the answer itself, so scores can't be faked).
// Every game has one daily puzzle, the same for everyone on a Dhaka date: it is built from a random
// generator seeded with the game's name and the date. Tested in tests/games-core.test.ts.

export type GameId =
  | 'relay-rush'
  | 'twin-trails'
  | 'spare-dash'
  | 'safe-or-not'
  | 'how-far'
  | 'handshake-beat'

export const GAME_IDS: GameId[] = [
  'relay-rush',
  'twin-trails',
  'spare-dash',
  'safe-or-not',
  'how-far',
  'handshake-beat',
]

// What a finished play is worth. `detail` is one short line for the result sheet.
export type GameResult = { score: number; max: number; won: boolean; detail: string }

// A game: build the puzzle from a seed, check that an answer has the right shape (null = reject),
// and score it. The same three functions run in the browser and on the server.
export type GameDef<P, A> = {
  id: GameId
  make: (seed: number) => P
  check: (puzzle: P, answer: unknown) => A | null
  score: (puzzle: P, answer: A) => GameResult
}

// FNV-1a: turns text into a 32-bit number (the seed)
export function hashSeed(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

// mulberry32: a small, fast random generator; the same seed always gives the same numbers in [0, 1)
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const pick = <T>(r: () => number, list: T[]): T => list[Math.floor(r() * list.length)]
export const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))

// a shuffled copy (Fisher-Yates)
export function shuffle<T>(r: () => number, list: T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// "YYYY-MM-DD" in Dhaka (UTC+6 all year)
export function dhakaDay(d: Date = new Date()): string {
  return new Date(d.getTime() + 6 * 3600_000).toISOString().slice(0, 10)
}

export const dailySeed = (game: GameId, day: string) => hashSeed(`${game}:${day}`)

// Points for a scored play: 0-10 from the score, +5 for a win (15 at most). Same rule as the database.
export function playPoints(r: GameResult): number {
  const base = r.max > 0 ? Math.round((10 * r.score) / r.max) : 0
  return Math.min(10, Math.max(0, base)) + (r.won ? 5 : 0)
}

// small helpers the answer checkers share
export const isIntArray = (v: unknown, maxLen: number): v is number[] =>
  Array.isArray(v) && v.length <= maxLen && v.every((x) => Number.isInteger(x))
export const isNumArray = (v: unknown, maxLen: number): v is number[] =>
  Array.isArray(v) && v.length <= maxLen && v.every((x) => typeof x === 'number' && Number.isFinite(x))

// --- anti-cheat (owner, 6 Dec) ---

// Practice puzzles come from the server with a random seed, never the scored daily one (else a practice
// reveal would hand out today's answers).
export const practiceSeedOk = (game: GameId, seed: number, day: string) =>
  Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff && seed !== dailySeed(game, day)

// One answer per round, saved on the server before that round's answer is shown. They come in order,
// and a revealed answer can't change (the same one again is fine). Returns the new list, or null.
export function lockAnswer<T>(saved: T[], index: number, answer: T): T[] | null {
  if (!Number.isInteger(index) || index < 0 || index > saved.length) return null
  if (index < saved.length) return JSON.stringify(saved[index]) === JSON.stringify(answer) ? saved : null
  return [...saved, answer]
}
