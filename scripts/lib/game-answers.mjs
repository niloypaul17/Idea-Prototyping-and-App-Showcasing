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

// Play one game the way the app does (anti-cheat, 6 Dec): Safe or Not? and How Far? answer round by
// round ('reveal'), Handshake Beat says 'start' and then waits as long as the song lasts before sending.
const invoke = (client, body) => client.functions.invoke('games', { body })
export async function playLikeTheApp(client, id, puzzle, answer) {
  if (id === 'safe-or-not' || id === 'how-far') {
    for (const [index, a] of answer.entries()) {
      const r = await invoke(client, { op: 'reveal', game: id, index, answer: a })
      if (r.error) return r
    }
  }
  if (id === 'handshake-beat') {
    const s = await invoke(client, { op: 'start', game: id })
    if (s.error) return s
    await new Promise((done) => setTimeout(done, puzzle.endMs + 200))
  }
  return invoke(client, { game: id, answer })
}
