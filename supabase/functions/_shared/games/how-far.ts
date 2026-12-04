// How Far? Five rounds: two Dhaka places are pinned on the map; guess the straight-line distance.
// Each round is worth up to 2 points (exact) down to 0 (half or more off). A win = off by 25% or less
// on average. Knowing your city's distances helps you judge trips, fares and relays.
// Tested in tests/game-how-far.test.ts.
import { isNumArray, rng, type GameDef } from './core.ts'
import { DHAKA_PLACES, type Place } from './dhaka-places.ts'

export type HowFarRound = { a: Place; b: Place; km: number }
export type HowFarPuzzle = { rounds: HowFarRound[] }
export const MAX_GUESS_KM = 40

// great-circle distance in km (haversine)
export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

const roundPoints = (guess: number, km: number) => Math.max(0, 2 - (4 * Math.abs(guess - km)) / km)

export const howFar: GameDef<HowFarPuzzle, number[]> = {
  id: 'how-far',
  make(seed) {
    const r = rng(seed)
    const rounds: HowFarRound[] = []
    const used = new Set<string>()
    while (rounds.length < 5) {
      const a = DHAKA_PLACES[Math.floor(r() * DHAKA_PLACES.length)]
      const b = DHAKA_PLACES[Math.floor(r() * DHAKA_PLACES.length)]
      const key = [a.name, b.name].sort().join('|')
      const km = kmBetween(a, b)
      if (a === b || used.has(key) || km < 2 || km > 20) continue
      used.add(key)
      rounds.push({ a, b, km: Math.round(km * 10) / 10 })
    }
    return { rounds }
  },
  check(p, answer) {
    if (!isNumArray(answer, p.rounds.length) || answer.length !== p.rounds.length) return null
    if (answer.some((g) => g < 0 || g > MAX_GUESS_KM)) return null
    return answer
  },
  score(p, guesses) {
    const errs = guesses.map((g, i) => Math.abs(g - p.rounds[i].km) / p.rounds[i].km)
    const mean = errs.reduce((s, e) => s + e, 0) / errs.length
    const total = guesses.reduce((s, g, i) => s + roundPoints(g, p.rounds[i].km), 0)
    return {
      score: Math.round(total),
      max: 10,
      won: mean <= 0.25 + 1e-9,
      detail: `Off by ${Math.round(mean * 100)}% on average`,
    }
  },
}
