// Relay Rush: a puzzle version of Haatmilao's Relay Chain. A small city map, a parcel at one place
// that must reach another, and six riders, each going along their own route at their own times.
// Pick riders in order. A hand-over works where the next rider's route passes AFTER the parcel is
// there. Fewest hops wins most; ties go to the earliest arrival. The best chain scores 10; each extra
// hop costs 2 and every 10 minutes later costs 1 (not below 3). Any chain that delivers is a win.
// Tested in tests/game-relay-rush.test.ts.
import { isIntArray, randInt, rng, shuffle, type GameDef } from './core.ts'

export type RushPlace = { id: number; name: string; x: number; y: number } // x, y in 0..100
// times[i] = the minute the rider is at path[i] (minutes after the parcel is ready)
export type RushRider = { id: number; name: string; path: number[]; times: number[] }
export type RushPuzzle = { places: RushPlace[]; riders: RushRider[]; from: number; to: number }

const NAMES = ['Kuril', 'Kuratoli', 'Banani', 'Gulshan 1', 'Badda', 'Bashundhara', 'Mohakhali', 'Notun Bazar', 'Nadda', 'Khilkhet']
const RIDERS = ['Rafi', 'Mitu', 'Arif', 'Sadia', 'Tanvir', 'Nusrat']
const MAX_HOPS = 4

type Run = { ok: true; arrive: number; drops: number[] } | { ok: false }

// Follow the parcel along the chosen riders, trying every hand-over place, and keep the earliest arrival.
export function runChain(p: RushPuzzle, riders: number[]): Run {
  let best: { arrive: number; drops: number[] } | null = null
  const go = (k: number, place: number, ready: number, drops: number[]) => {
    const r = p.riders[riders[k]]
    const i = r.path.indexOf(place)
    if (i < 0 || r.times[i] < ready) return // never passes here, or passes before the parcel is here
    for (let j = i + 1; j < r.path.length; j++) {
      const at = r.path[j]
      if (k === riders.length - 1) {
        if (at === p.to && (!best || r.times[j] < best.arrive)) best = { arrive: r.times[j], drops: [...drops, at] }
      } else {
        go(k + 1, at, r.times[j], [...drops, at])
      }
    }
  }
  go(0, p.from, 0, [])
  return best ? { ok: true, ...(best as { arrive: number; drops: number[] }) } : { ok: false }
}

// every chain of up to 4 different riders; fewest hops, then earliest arrival
export function bestChain(p: RushPuzzle): { riders: number[]; arrive: number } | null {
  let best: { riders: number[]; arrive: number } | null = null
  const go = (chain: number[]) => {
    if (chain.length) {
      const run = runChain(p, chain)
      if (
        run.ok &&
        (!best || chain.length < best.riders.length || (chain.length === best.riders.length && run.arrive < best.arrive))
      )
        best = { riders: [...chain], arrive: run.arrive }
    }
    if (chain.length >= MAX_HOPS) return
    for (const r of p.riders) if (!chain.includes(r.id)) go([...chain, r.id])
  }
  go([])
  return best
}

const dist = (a: RushPlace, b: RushPlace) => Math.hypot(a.x - b.x, a.y - b.y)
const segMinutes = (a: RushPlace, b: RushPlace) => 3 + Math.round(dist(a, b) / 8)

// a rider along `path`, at path[0] at minute `start`
function rideFrom(places: RushPlace[], path: number[], start: number) {
  const times = [start]
  for (let i = 1; i < path.length; i++) times.push(times[i - 1] + segMinutes(places[path[i - 1]], places[path[i]]))
  return times
}

export const relayRush: GameDef<RushPuzzle, number[]> = {
  id: 'relay-rush',
  make(seed) {
    const r = rng(seed)
    // 8 places spread over the map, at least 20 apart
    const names = shuffle(r, NAMES)
    const places: RushPlace[] = []
    while (places.length < 8) {
      const c = { id: places.length, name: names[places.length], x: randInt(r, 10, 90), y: randInt(r, 12, 88) }
      if (places.every((q) => dist(q, c) >= 20)) places.push(c)
    }
    // start and goal far apart
    let from = 0
    let to = 1
    let far = 0
    for (const a of places)
      for (const b of places)
        if (dist(a, b) > far && r() < 0.6) {
          far = dist(a, b)
          from = a.id
          to = b.id
        }
    if (from === to) to = (from + 1) % 8

    // a guaranteed chain of 2 or 3 riders: from -> H1 (-> H2) -> to
    const hops = r() < 0.5 ? 2 : 3
    const middle = shuffle(r, places.filter((q) => q.id !== from && q.id !== to)).map((q) => q.id)
    const keys = [from, ...middle.slice(0, hops - 1), to]
    const spare = middle.slice(hops - 1) // places for detours
    const made: Omit<RushRider, 'id' | 'name'>[] = []
    let ready = 0
    for (let k = 0; k < hops; k++) {
      const atKey = ready + randInt(r, 1, 6) // passes the hand-over a little after the parcel arrives
      // sometimes the rider comes from another place first (only if that still starts at minute 0 or later)
      let pre = r() < 0.5 ? [spare[randInt(r, 0, spare.length - 1)]] : []
      if (pre.length && atKey - segMinutes(places[pre[0]], places[keys[k]]) < 0) pre = []
      const path = [...pre, keys[k], keys[k + 1]]
      const lead = pre.length ? segMinutes(places[pre[0]], places[keys[k]]) : 0
      const times = rideFrom(places, path, atKey - lead)
      made.push({ path, times })
      ready = times[times.length - 1]
    }
    // the others ride elsewhere (never straight from the start to the goal)
    while (made.length < 6) {
      const path = shuffle(r, places.map((q) => q.id)).slice(0, randInt(r, 2, 3))
      const fi = path.indexOf(from)
      const ti = path.indexOf(to)
      if (fi >= 0 && ti > fi) continue
      made.push({ path, times: rideFrom(places, path, randInt(r, 0, 40)) })
    }
    const riders = shuffle(r, made).map((m, id) => ({ id, name: RIDERS[id], ...m }))
    return { places, riders, from, to }
  },
  check(p, answer) {
    if (!isIntArray(answer, MAX_HOPS) || answer.length === 0) return null
    if (new Set(answer).size !== answer.length) return null
    if (answer.some((id) => id < 0 || id >= p.riders.length)) return null
    return answer
  },
  score(p, chain) {
    const run = runChain(p, chain)
    if (!run.ok) return { score: 0, max: 10, won: false, detail: 'The parcel did not arrive' }
    const best = bestChain(p)!
    const extra = chain.length - best.riders.length
    const late = run.arrive - best.arrive
    const isBest = extra === 0 && late === 0
    const score = isBest ? 10 : Math.min(9, Math.max(3, 10 - 2 * extra - Math.floor(late / 10)))
    const hopsText = `${chain.length} ${chain.length === 1 ? 'hop' : 'hops'}`
    return { score, max: 10, won: true, detail: `Delivered in ${hopsText}, ${run.arrive} minutes${isBest ? ', the best chain' : ''}` }
  },
}
