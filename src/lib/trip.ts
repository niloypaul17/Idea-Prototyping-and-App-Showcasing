// The maths of a recorded trip (tours only). No React and no phone parts here, so it can be tested: tests/trip.test.ts.
// While recording, everything that happens is written down as a list of events (src/lib/tripRecorder.ts keeps the list on
// the phone). build() reads the list and makes the parts: one part = one line on the map, in one way of travelling.
// A part ends when the person changes, pauses, or when the phone was silent for a while: that is a gap, never a made-up line.
import { distanceM } from './geo.ts'

export type Mode = 'walk' | 'run' | 'cycle' | 'rickshaw' | 'cng' | 'bus' | 'car' | 'train' | 'boat'
/** longitude, latitude, seconds since the start */
export type Pt = [number, number, number]
export type Part = { m: Mode; p: Pt[] }
export type Ev = { t: number; mode: Mode } | { t: number; pause: true } | { t: number; lat: number; lng: number; acc: number }

// kmh: faster than this in this way of travelling is probably a mistake of the phone
export const MODES: { id: Mode; label: string; color: string; kmh: number }[] = [
  { id: 'walk', label: 'Walk', color: '#0b8a7d', kmh: 12 },
  { id: 'run', label: 'Run', color: '#e0457b', kmh: 28 },
  { id: 'cycle', label: 'Cycle', color: '#3f9b2f', kmh: 50 },
  { id: 'rickshaw', label: 'Rickshaw', color: '#e08a00', kmh: 40 },
  { id: 'cng', label: 'CNG', color: '#7a9a01', kmh: 80 },
  { id: 'bus', label: 'Bus', color: '#d8432b', kmh: 120 },
  { id: 'car', label: 'Car', color: '#2f6fd0', kmh: 140 },
  { id: 'train', label: 'Train', color: '#8a5a3c', kmh: 150 },
  { id: 'boat', label: 'Boat', color: '#1593b8', kmh: 70 },
]
export const modeOf = (id: Mode) => MODES.find((m) => m.id === id) ?? MODES[0]

const WEAK = 60 // metres: a position less sure than this is not used
const FASTEST = 45 // metres per second (162 km/h): nothing on a tour is faster
const SILENT = 60 // seconds without a position
const SILENT_M = 150 // and this far away afterwards: a gap

export const metres = (a: Pt, b: Pt) => distanceM({ lat: a[1], lng: a[0] }, { lat: b[1], lng: b[0] })

export type Rec = { start: number; on: boolean; mode: Mode; parts: Part[]; held?: Pt }

/** Add one event. Changes `r` itself: a long trip has thousands of events. */
export function step(r: Rec, e: Ev): Rec {
  const part = r.parts.at(-1)
  const last = part?.p.at(-1)
  if ('pause' in e) return Object.assign(r, { on: false, held: undefined })
  if ('mode' in e) {
    if (r.on && part && part.m === e.mode) return r
    if (part && !last) r.parts.pop()
    r.parts.push({ m: e.mode, p: r.on && last ? [[...last]] : [] }) // changed on the way: the lines touch
    return Object.assign(r, { on: true, mode: e.mode, held: undefined })
  }
  if (!r.on || !part || !(e.acc <= WEAK)) return r
  const now: Pt = [Math.round(e.lng * 1e5) / 1e5, Math.round(e.lat * 1e5) / 1e5, Math.round((e.t - r.start) / 1000)]
  if (!last) {
    part.p.push(now)
    return r
  }
  const secs = now[2] - last[2]
  const far = metres(last, now)
  if (secs <= 0) return r
  if (far < Math.max(6, e.acc / 2)) {
    // standing still: the time goes on, the place does not
    if (part.p.length > 1) last[2] = now[2]
    else part.p.push([last[0], last[1], now[2]])
    r.held = undefined
    return r
  }
  const speed = far / secs
  if (speed > (secs > SILENT ? FASTEST : modeOf(part.m).kmh / 3.6)) {
    // a jump. Once is a mistake; when the next position says the same, the person really is going that fast
    const again = r.held && speed <= FASTEST && metres(r.held, now) / Math.max(1, now[2] - r.held[2]) <= FASTEST
    if (!again) {
      r.held = now
      return r
    }
  }
  r.held = undefined
  if (secs > SILENT && far > SILENT_M) r.parts.push({ m: part.m, p: [now] })
  else part.p.push(now)
  return r
}

export const newRec = (start: number): Rec => ({ start, on: false, mode: 'walk', parts: [] })
export const build = (events: Ev[]): Rec => events.reduce(step, newRec(events[0]?.t ?? 0))

export type Stat = { mode: Mode; metres: number; seconds: number }
const lengthOf = (p: Pt[]) => p.slice(1).reduce((n, x, i) => n + metres(p[i], x), 0)

/** Distance and time, all together and for each way of travelling. Gaps count for nothing. */
export function stats(parts: Part[]): { metres: number; seconds: number; by: Stat[] } {
  const by: Stat[] = []
  for (const { m, p } of parts) {
    if (p.length < 2) continue
    let s = by.find((x) => x.mode === m)
    if (!s) by.push((s = { mode: m, metres: 0, seconds: 0 }))
    s.metres += lengthOf(p)
    s.seconds += p.at(-1)![2] - p[0][2]
  }
  return { metres: by.reduce((n, s) => n + s.metres, 0), seconds: by.reduce((n, s) => n + s.seconds, 0), by }
}

/** How far (metres) a point is from the straight line between two others. Flat maths: fine for these lengths. */
function offLine(x: Pt | [number, number], a: Pt, b: Pt): number {
  const kx = 111_195 * Math.cos((a[1] * Math.PI) / 180)
  const [bx, by] = [(b[0] - a[0]) * kx, (b[1] - a[1]) * 111_195]
  const [px, py] = [(x[0] - a[0]) * kx, (x[1] - a[1]) * 111_195]
  const f = Math.min(1, Math.max(0, (px * bx + py * by) / (bx * bx + by * by || 1)))
  return Math.hypot(px - f * bx, py - f * by)
}

/** Keep only the corners that matter (Douglas-Peucker): nothing moves more than `off` metres. */
function thin(p: Pt[], off: number): Pt[] {
  if (p.length < 3) return p
  const keep = new Set([0, p.length - 1])
  const todo: [number, number][] = [[0, p.length - 1]]
  while (todo.length) {
    const [a, b] = todo.pop()!
    let worst = off, at = 0
    for (let i = a + 1; i < b; i++) {
      const d = offLine(p[i], p[a], p[b])
      if (d > worst) (worst = d), (at = i)
    }
    if (at) keep.add(at), todo.push([a, at], [at, b])
  }
  return p.filter((_, i) => keep.has(i))
}

/** The same trip in at most `max` points, for saving and drawing. */
export function simplify(parts: Part[], max = 500): Part[] {
  let out = parts.filter((x) => x.p.length > 1)
  if (out.length * 2 > max) {
    // more pieces than fit: the longest ones stay, in their order
    const best = new Set([...out].sort((a, b) => lengthOf(b.p) - lengthOf(a.p)).slice(0, Math.floor(max / 2)))
    out = out.filter((x) => best.has(x))
  }
  const count = () => out.reduce((n, x) => n + x.p.length, 0)
  for (let off = 2; count() > max; off *= 1.6) out = out.map((x) => ({ m: x.m, p: thin(x.p, off) }))
  return out
}

/** Leave out everything near the first and the last point, so nobody sees where a person lives. */
export function hideEnds(parts: Part[], within = 200): Part[] {
  const all = parts.filter((x) => x.p.length)
  if (!all.length) return []
  const ends = [all[0].p[0], all.at(-1)!.p.at(-1)!]
  const out: Part[] = []
  for (const { m, p } of all) {
    let run: Pt[] = []
    for (const x of p) {
      if (ends.some((e) => metres(e, x) < within)) {
        if (run.length > 1) out.push({ m, p: run })
        run = []
      } else run.push(x)
    }
    if (run.length > 1) out.push({ m, p: run })
  }
  return out
}

/** The trip up to so many metres, for the replay. The last point is where the traveller is. */
export function upTo(parts: Part[], far: number): Part[] {
  const out: Part[] = []
  for (const { m, p } of parts) {
    const line: Pt[] = [p[0]]
    out.push({ m, p: line })
    for (let i = 1; i < p.length; i++) {
      const d = metres(p[i - 1], p[i])
      if (d > far) {
        const f = far / d
        line.push(p[i].map((v, k) => p[i - 1][k] + (v - p[i - 1][k]) * f) as Pt)
        return out
      }
      far -= d
      line.push(p[i])
    }
  }
  return out
}

/** Which of these places the trip passed. */
export const visited = <T extends { lat: number; lng: number }>(parts: Part[], places: T[], within = 500): T[] =>
  places.filter((x) => parts.some(({ p }) => p.some((b, i) => i > 0 && offLine([x.lng, x.lat], p[i - 1], b) <= within)))
