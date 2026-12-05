// Handshake Beat: two hands swing toward each other on a beat that speeds up. Tap the moment they meet.
// 20 beats; within 60 ms is perfect (1), within 140 ms good (0.6), else a miss. 14 hits or more wins.
// A timing game can't be fully proven on the server: it still replays the taps against the day's beats,
// and refuses impossible ones (too many, out of order, every tap exactly on the beat, taps too even to be a
// person, or sent back sooner than the song lasts: see tooPerfect and realTimeOk).
// Tested in tests/game-handshake-beat.test.ts.
import { isNumArray, rng, type GameDef } from './core.ts'

export type BeatPuzzle = { beats: number[]; endMs: number } // beat times in ms from the start
export const PERFECT_MS = 60
export const GOOD_MS = 140
const BEATS = 20
const MAX_TAPS = 40

// match each beat to the nearest unused tap within GOOD_MS
export function judgeTaps(beats: number[], taps: number[]) {
  const used = new Set<number>()
  let perfect = 0
  let good = 0
  for (const b of beats) {
    let bestI = -1
    let bestD = Infinity
    taps.forEach((t, i) => {
      const d = Math.abs(t - b)
      if (!used.has(i) && d <= GOOD_MS && d < bestD) {
        bestI = i
        bestD = d
      }
    })
    if (bestI < 0) continue
    used.add(bestI)
    if (bestD <= PERFECT_MS) perfect++
    else good++
  }
  return { perfect, good, miss: beats.length - perfect - good }
}

// A script taps a fixed delay after every beat; people wobble by tens of ms. If 10 or more taps hit a
// beat and their offsets (tap - beat) spread by less than 5 ms (standard deviation), it is not a person.
export function tooPerfect(beats: number[], taps: number[]): boolean {
  const offsets: number[] = []
  const used = new Set<number>()
  for (const b of beats) {
    let best = -1
    taps.forEach((t, i) => {
      if (!used.has(i) && Math.abs(t - b) <= GOOD_MS && (best < 0 || Math.abs(t - b) < Math.abs(taps[best] - b))) best = i
    })
    if (best >= 0) {
      used.add(best)
      offsets.push(taps[best] - b)
    }
  }
  if (offsets.length < 10) return false
  const mean = offsets.reduce((s, o) => s + o, 0) / offsets.length
  const sd = Math.sqrt(offsets.reduce((s, o) => s + (o - mean) ** 2, 0) / offsets.length)
  return sd < 5
}

// The server notes when a scored play starts. Sending it back sooner than the song lasts means nobody
// played it; much later (15 min) means the start belongs to an old try. 1 s slack for clocks and network.
export const realTimeOk = (p: BeatPuzzle, elapsedMs: number) =>
  elapsedMs >= p.endMs - 1000 && elapsedMs <= 15 * 60_000

export const handshakeBeat: GameDef<BeatPuzzle, number[]> = {
  id: 'handshake-beat',
  make(seed) {
    const r = rng(seed)
    const beats = [1500]
    for (let i = 0; i < BEATS - 1; i++) {
      const gap = 900 - (450 * i) / (BEATS - 2) + Math.round((r() - 0.5) * 80)
      beats.push(beats[i] + Math.round(Math.min(960, Math.max(400, gap))))
    }
    return { beats, endMs: beats[BEATS - 1] + 1500 }
  },
  check(p, answer) {
    if (!isNumArray(answer, MAX_TAPS)) return null
    if (answer.some((t, i) => t < 0 || t > p.endMs || (i > 0 && t < answer[i - 1]))) return null
    // a person is never exactly on every beat
    const exact = answer.filter((t) => p.beats.includes(t)).length
    if (answer.length >= 10 && exact === answer.length) return null
    if (tooPerfect(p.beats, answer)) return null
    return answer
  },
  score(p, taps) {
    const j = judgeTaps(p.beats, taps)
    const hits = j.perfect + j.good
    return {
      score: Math.round(((j.perfect + 0.6 * j.good) * 10) / BEATS),
      max: 10,
      won: hits >= 14,
      detail: `${j.perfect} perfect, ${j.good} good, ${j.miss} missed`,
    }
  },
}
