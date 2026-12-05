// Safe or Not? rules WITHOUT the question bank, so the app can import them and never holds the answers
// (anti-cheat, owner 6 Dec). The bank and the daily puzzle builder are in safe-or-not.ts (server only).
// 2 points per right answer; 4 or 5 right is a win. Tested in tests/game-safe-or-not.test.ts.
import type { Scenario } from './safe-or-not-bank.ts'

export type SafePuzzle = { cards: Scenario[] }
export type SafeAnswer = boolean[]
// what the app gets: the situations only. Each answer and tip comes one card at a time, after the
// player's answer is saved on the server (op 'reveal' in the games function).
export type PublicSafePuzzle = { cards: { text: string }[] }
export type SafeReveal = { safe: boolean; tip: string }

export const publicSafe = (p: SafePuzzle): PublicSafePuzzle => ({ cards: p.cards.map((c) => ({ text: c.text })) })

export function checkSafe(p: { cards: unknown[] }, answer: unknown): SafeAnswer | null {
  if (!Array.isArray(answer) || answer.length !== p.cards.length) return null
  if (!answer.every((a) => typeof a === 'boolean')) return null
  return answer as boolean[]
}

export function scoreSafe(p: SafePuzzle, answer: SafeAnswer) {
  const right = answer.filter((a, i) => a === p.cards[i].safe).length
  return { score: right * 2, max: 10, won: right >= 4, detail: `${right} of 5 right` }
}
