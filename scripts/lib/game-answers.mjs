// The best answer to each game's puzzle, for scripts/e2e-games.mjs (a perfect player).
export const BEST = {
  'safe-or-not': (p) => p.cards.map((c) => c.safe),
}
