// Handshake Beat: two hands swing toward each other on a beat that speeds up. Tap the moment they meet.
// 20 beats; within 60 ms is perfect (1), within 140 ms good (0.6), else a miss. 14 hits or more wins.
// A timing game can't be fully proven on the server: it still replays the taps against the day's beats,
// and refuses impossible ones (too many, out of order, or every tap exactly on the beat).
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
