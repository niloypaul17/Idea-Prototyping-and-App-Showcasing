// Safe or Not? Five short help, meet-up and travel situations a day; say whether each is safe.
// Each answer shows a one-line tip. This file holds the bank, so only the server imports it; the app
// uses safe-or-not-rules.ts and gets the cards from the games function. Tested in tests/game-safe-or-not.test.ts.
import { rng, shuffle, type GameDef } from './core.ts'
import { SAFETY_BANK } from './safe-or-not-bank.ts'
import { checkSafe, scoreSafe, type SafeAnswer, type SafePuzzle } from './safe-or-not-rules.ts'

export * from './safe-or-not-rules.ts'

export const safeOrNot: GameDef<SafePuzzle, SafeAnswer> = {
  id: 'safe-or-not',
  make(seed) {
    return { cards: shuffle(rng(seed), SAFETY_BANK).slice(0, 5) }
  },
  check: checkSafe,
  score: scoreSafe,
}
