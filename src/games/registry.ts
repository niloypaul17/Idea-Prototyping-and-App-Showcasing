// The games as the APP knows them. Same rules as the server's list (supabase/functions/_shared/games/
// index.ts), except Safe or Not?: the app must never hold its question bank and answers (anti-cheat,
// owner 6 Dec), so here it has only the rules (check, score) and no puzzle builder. Its cards come from
// the games function (loadSafePuzzle in src/lib/games.ts).
import type { GameDef, GameId } from '../../supabase/functions/_shared/games/core.ts'
import { relayRush } from '../../supabase/functions/_shared/games/relay-rush.ts'
import { twinTrails } from '../../supabase/functions/_shared/games/twin-trails.ts'
import { spareDash } from '../../supabase/functions/_shared/games/spare-dash.ts'
import { howFar } from '../../supabase/functions/_shared/games/how-far.ts'
import { handshakeBeat } from '../../supabase/functions/_shared/games/handshake-beat.ts'
import { checkSafe, scoreSafe } from '../../supabase/functions/_shared/games/safe-or-not-rules.ts'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const CLIENT_GAMES: Record<GameId, GameDef<any, any>> = {
  'relay-rush': relayRush,
  'twin-trails': twinTrails,
  'spare-dash': spareDash,
  'safe-or-not': {
    id: 'safe-or-not',
    make: () => {
      throw new Error('Safe or Not? cards come from the server')
    },
    check: checkSafe,
    score: scoreSafe,
  },
  'how-far': howFar,
  'handshake-beat': handshakeBeat,
}

// games whose puzzle comes from the server instead of being built in the app
export const SERVER_PUZZLE: GameId[] = ['safe-or-not']
