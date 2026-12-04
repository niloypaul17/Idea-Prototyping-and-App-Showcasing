// Safe or Not? Five short help, meet-up and travel situations a day; say whether each is safe.
// Each answer shows a one-line tip. 2 points per right answer; 4 or 5 right is a win.
// Tested in tests/game-safe-or-not.test.ts.
import { rng, shuffle, type GameDef } from './core.ts'
import { SAFETY_BANK, type Scenario } from './safe-or-not-bank.ts'

export type SafePuzzle = { cards: Scenario[] }
export type SafeAnswer = boolean[]

export const safeOrNot: GameDef<SafePuzzle, SafeAnswer> = {
  id: 'safe-or-not',
  make(seed) {
    return { cards: shuffle(rng(seed), SAFETY_BANK).slice(0, 5) }
  },
  check(p, answer) {
    if (!Array.isArray(answer) || answer.length !== p.cards.length) return null
    if (!answer.every((a) => typeof a === 'boolean')) return null
    return answer as boolean[]
  },
  score(p, answer) {
    const right = answer.filter((a, i) => a === p.cards[i].safe).length
    return { score: right * 2, max: 10, won: right >= 4, detail: `${right} of 5 right` }
  },
}
