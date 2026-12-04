// The best answer to each game's puzzle, for scripts/e2e-games.mjs (a perfect player).
import { bestChain } from '../../supabase/functions/_shared/games/relay-rush.ts'
import { bestPlan } from '../../supabase/functions/_shared/games/spare-dash.ts'

export const BEST = {
  'relay-rush': (p) => bestChain(p).riders,
  'twin-trails': (p) => [0, 1, 2, 3, 4, 5].flatMap((k) => p.cards.map((c, i) => (c.pair === k ? i : -1)).filter((i) => i >= 0)),
  'spare-dash': (p) => bestPlan(p).order,
  'safe-or-not': (p) => p.cards.map((c) => c.safe),
  'how-far': (p) => p.rounds.map((r) => r.km),
  // a steady human: a little early or late on every beat
  'handshake-beat': (p) => p.beats.map((b, i) => b + (i % 2 ? 21 : -18)),
}
