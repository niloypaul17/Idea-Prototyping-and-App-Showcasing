// Spare Minutes Dash: you have 15 minutes at the bus stop. Seven small tasks are around you on a street
// grid (1 block = 1 minute of walking), each with its own time and help value. Pick tasks in order;
// the walk back to the stop must fit too. Score = your help compared with the best possible plan
// (worked out exactly by trying every order); 70% of the best or more is a win.
// Tested in tests/game-spare-dash.test.ts.
import { isIntArray, randInt, rng, shuffle, type GameDef } from './core.ts'

export type SpareTask = { id: number; title: string; x: number; y: number; minutes: number; value: number }
export type SparePuzzle = { minutes: number; tasks: SpareTask[] }

const TITLES = [
  'Is the canteen open?',
  'Photo of the notice board',
  'Explain one recursion example',
  'Carry one relay hop',
  'Does the ATM have cash?',
  'Hold a library seat',
  'Fair CNG fare from here?',
  'Return a borrowed calculator',
  'Show a new student the lab',
  'Check the bus queue length',
  'Pass notes to a classmate',
  'Help carry books to the hall',
]

const walk = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
const STOP = { x: 0, y: 0 }

// minutes a plan takes: walk to each task in order, do it, then walk back to the stop
export function planMinutes(p: SparePuzzle, order: number[]): number {
  if (order.length === 0) return 0
  let at = STOP
  let total = 0
  for (const id of order) {
    const t = p.tasks[id]
    total += walk(at, t) + t.minutes
    at = t
  }
  return total + walk(at, STOP)
}

const planValue = (p: SparePuzzle, order: number[]) => order.reduce((s, id) => s + p.tasks[id].value, 0)

// the most help that fits, by depth-first search over every order (7 tasks: at most ~14 000 plans)
export function bestPlan(p: SparePuzzle): { order: number[]; value: number } {
  let best = { order: [] as number[], value: 0 }
  const go = (order: number[], used: Set<number>) => {
    const v = planValue(p, order)
    if (v > best.value) best = { order: [...order], value: v }
    for (const t of p.tasks) {
      if (used.has(t.id)) continue
      const next = [...order, t.id]
      if (planMinutes(p, next) > p.minutes) continue
      used.add(t.id)
      go(next, used)
      used.delete(t.id)
    }
  }
  go([], new Set())
  return best
}

export const spareDash: GameDef<SparePuzzle, number[]> = {
  id: 'spare-dash',
  make(seed) {
    const r = rng(seed)
    const spots: { x: number; y: number }[] = []
    for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) if (x || y) spots.push({ x, y })
    // two tasks close by (so there is always something to do), the rest anywhere
    const near = shuffle(r, spots.filter((s) => walk(s, STOP) <= 2)).slice(0, 2)
    const rest = shuffle(r, spots.filter((s) => !near.some((n) => n.x === s.x && n.y === s.y))).slice(0, 5)
    const titles = shuffle(r, TITLES)
    const tasks = [...near, ...rest].map((s, id) => {
      const minutes = randInt(r, 2, 4)
      return { id, title: titles[id], x: s.x, y: s.y, minutes, value: Math.min(5, minutes - 1 + randInt(r, 0, 2)) }
    })
    return { minutes: 15, tasks }
  },
  check(p, answer) {
    if (!isIntArray(answer, p.tasks.length)) return null
    if (new Set(answer).size !== answer.length) return null
    if (answer.some((id) => id < 0 || id >= p.tasks.length)) return null
    if (planMinutes(p, answer) > p.minutes) return null
    return answer
  },
  score(p, order) {
    const best = bestPlan(p).value
    const value = planValue(p, order)
    const share = best > 0 ? value / best : 0
    return {
      score: Math.round(10 * share),
      max: 10,
      won: share >= 0.7,
      detail: `${value} help points of a possible ${best}, in ${planMinutes(p, order)} of ${p.minutes} minutes`,
    }
  },
}
