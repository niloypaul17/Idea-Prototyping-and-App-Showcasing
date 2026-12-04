// Twin Trails: a memory game about Route Twins. 12 face-down cards, 6 pairs; each card is a commuter's
// trip ("Kuril -> Banani, 8:10, bus"). Flip two at a time and find the twins: same trip, same time.
// Two pairs are near-misses (same places, another time), so read the time too.
// Perfect = all 6 pairs in 6 turns (10 points); each extra turn costs 1 (not below 1).
// Tested in tests/game-twin-trails.test.ts.
import { isIntArray, rng, shuffle, type GameDef } from './core.ts'

export type TrailCard = { pair: number; from: string; to: string; time: string; mode: string }
export type TrailsPuzzle = { cards: TrailCard[] }

const STOPS = [
  'Kuril', 'Banani', 'Kuratoli', 'Mirpur 10', 'Farmgate', 'Uttara', 'Badda',
  'Gulshan 1', 'Mohakhali', 'Shahbag', 'Bashundhara', 'Dhanmondi',
]
const MODES = ['walk', 'bus', 'rickshaw', 'CNG']
const MAX_FLIPS = 120
const PAIRS = 6

const clock = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`

export const twinTrails: GameDef<TrailsPuzzle, number[]> = {
  id: 'twin-trails',
  make(seed) {
    const r = rng(seed)
    const stops = shuffle(r, STOPS)
    const trips: Omit<TrailCard, 'pair'>[] = []
    for (let i = 0; i < 4; i++) {
      const depart = 7 * 60 + Math.floor(r() * 15) * 10 // 7:00 to 9:20
      trips.push({ from: stops[i * 2], to: stops[i * 2 + 1], time: clock(depart), mode: MODES[Math.floor(r() * MODES.length)] })
    }
    // two near-miss trips: the same places as the first two, 30 or 40 minutes later
    for (let i = 0; i < 2; i++) {
      const [h, m] = trips[i].time.split(':').map(Number)
      trips.push({ ...trips[i], time: clock(h * 60 + m + (i ? 40 : 30)) })
    }
    const cards = trips.flatMap((t, pair) => [{ pair, ...t }, { pair, ...t }])
    return { cards: shuffle(r, cards) }
  },
  check(p, answer) {
    if (!isIntArray(answer, MAX_FLIPS) || answer.length % 2 !== 0) return null
    const matched = new Set<number>()
    for (let i = 0; i < answer.length; i += 2) {
      const a = answer[i]
      const b = answer[i + 1]
      if (a === b || a < 0 || b < 0 || a >= p.cards.length || b >= p.cards.length) return null
      if (matched.has(a) || matched.has(b)) return null // a found pair stays face up
      if (p.cards[a].pair === p.cards[b].pair) {
        matched.add(a)
        matched.add(b)
      }
    }
    return answer
  },
  score(p, flips) {
    let found = 0
    for (let i = 0; i < flips.length; i += 2) if (p.cards[flips[i]].pair === p.cards[flips[i + 1]].pair) found++
    const turns = flips.length / 2
    if (found < PAIRS) {
      return { score: Math.round((5 * found) / PAIRS), max: 10, won: false, detail: `${found} of ${PAIRS} pairs found` }
    }
    return {
      score: Math.max(1, 10 - Math.max(0, turns - PAIRS)),
      max: 10,
      won: true,
      detail: `All twins found in ${turns} turns`,
    }
  },
}
