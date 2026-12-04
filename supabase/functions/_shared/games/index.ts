// All the minigames in one place, by id. The app and the `games` Edge Function both use this list.
// Each game's file has its own tests (tests/game-<id>.test.ts).
import type { GameDef, GameId } from './core.ts'
import { safeOrNot } from './safe-or-not.ts'

// deno-lint-ignore no-explicit-any
export const GAMES: Partial<Record<GameId, GameDef<any, any>>> = {
  'safe-or-not': safeOrNot,
}
