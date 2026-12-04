// All the minigames in one place, by id. The app and the `games` Edge Function both use this list.
// Each game's file has its own tests (tests/game-<id>.test.ts).
import type { GameDef, GameId } from './core.ts'
import { relayRush } from './relay-rush.ts'
import { twinTrails } from './twin-trails.ts'
import { spareDash } from './spare-dash.ts'
import { safeOrNot } from './safe-or-not.ts'
import { howFar } from './how-far.ts'
import { handshakeBeat } from './handshake-beat.ts'

// deno-lint-ignore no-explicit-any
export const GAMES: Record<GameId, GameDef<any, any>> = {
  'relay-rush': relayRush,
  'twin-trails': twinTrails,
  'spare-dash': spareDash,
  'safe-or-not': safeOrNot,
  'how-far': howFar,
  'handshake-beat': handshakeBeat,
}
