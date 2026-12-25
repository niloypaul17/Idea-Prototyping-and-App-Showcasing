// The app's own photo layouts, for stories (lib/collage.ts) and posts (MediaLook.tsx). Each layout cuts a sheet into
// shapes taken from things around us: a ribbon in the wind, stairs, a woven mat, a kite, a marigold, a hand fan.
// A shape is a list of points from 0 to 1 (part of the width and of the height). Shapes later in the list lie on top.
export type Point = [number, number]
export type Shape = Point[]
export const LAYOUTS = [
  { id: 'ribbon', label: 'Ribbon' },
  { id: 'stairs', label: 'Stairs' },
  { id: 'weave', label: 'Weave' },
  { id: 'kite', label: 'Kite' },
  { id: 'marigold', label: 'Marigold' },
  { id: 'fan', label: 'Fan' },
] as const
export type LayoutId = (typeof LAYOUTS)[number]['id']
export const MAX_IN_LAYOUT = 6

/** The plain look: photos side by side in rows, each in its own shape (width by height), so nothing is cut. Answers how many
 *  go in each row: rows about half as high as they are wide look best. */
export function rows(ratios: number[], best = 0.5): number[] {
  if (!ratios.length) return []
  let least = Infinity, plan: number[] = []
  for (let cut = 0; cut < 2 ** (ratios.length - 1); cut++) {
    const sums = [ratios[0]], counts = [1]
    ratios.slice(1).forEach((r, i) => (cut >> i) & 1 ? (sums.push(r), counts.push(1)) : (sums[sums.length - 1] += r, counts[counts.length - 1]++))
    const off = sums.reduce((n, s) => n + Math.log(1 / s / best) ** 2, 0) / sums.length
    if (off < least - 1e-9) [least, plan] = [off, counts]
  }
  return plan
}

const STEPS = 24
const line = (f: (t: number) => Point): Shape => Array.from({ length: STEPS + 1 }, (_, i) => f(i / STEPS))
const flip = (s: Shape) => [...s].reverse()

/** bands with the wave of the ribbon on Home */
function ribbon(n: number): Shape[] {
  const amp = 0.2 / n
  const edge = (k: number) => line((t) => [t, k === 0 ? 0 : k === n ? 1 : k / n + amp * Math.sin(t * Math.PI * 2 + k * 0.9)])
  return Array.from({ length: n }, (_, k) => [...edge(k), ...flip(edge(k + 1))])
}

/** two columns whose joints go down like steps */
function stairs(n: number): Shape[] {
  const left = Math.ceil(n / 2)
  const box = (x: number, w: number, y: number, h: number): Shape => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
  const column = (x: number, count: number, shift: number) =>
    Array.from({ length: count }, (_, k) => {
      const at = (j: number) => (j === 0 ? 0 : j === count ? 1 : j / count + shift)
      return box(x, 0.5, at(k), at(k + 1) - at(k))
    })
  if (n === 2) return [[[0, 0], [1, 0], [1, 0.38], [0.5, 0.38], [0.5, 0.62], [0, 0.62]], [[1, 0.38], [1, 1], [0, 1], [0, 0.62], [0.5, 0.62], [0.5, 0.38]]]
  return [...column(0, left, 0.09), ...column(0.5, n - left, -0.09)]
}

/** rows of a woven mat: wide and narrow pieces take turns, the joint between them bends */
function weave(n: number): Shape[] {
  const rows = Math.ceil(n / 2)
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / 2)
    const [top, bottom] = [r / rows, (r + 1) / rows]
    if (i === n - 1 && n % 2) return [[0, top], [1, top], [1, bottom], [0, bottom]]
    const mid = r % 2 ? 0.4 : 0.6
    const joint = line((t) => [mid + 0.05 * Math.sin(t * Math.PI * 2), top + (bottom - top) * t])
    return i % 2 ? [...joint, [1, bottom], [1, top]] : [[0, top], ...joint, [0, bottom]]
  })
}

/** the others fill the sheet; one lies on top in the middle */
function around(n: number, middle: Shape): Shape[] {
  const back: Shape[] = n === 2 ? [[[0, 0], [1, 0], [1, 1], [0, 1]]] : n === 3 ? [[[0, 0], [1, 0], [1, 0.42], [0, 0.58]], [[1, 0.42], [1, 1], [0, 1], [0, 0.58]]] : weave(n - 1)
  return [...back, middle]
}
const kite = (n: number) => around(n, [[0.5, 0.24], [0.84, 0.48], [0.5, 0.8], [0.16, 0.48]])
/** `tall`: height of the sheet divided by its width, so the flower stays round */
const marigold = (n: number, tall: number) =>
  around(n, Array.from({ length: 145 }, (_, i) => {
    const a = (i / 144) * Math.PI * 2
    const r = 0.29 + 0.022 * Math.abs(Math.sin(a * 6))
    return [0.5 + r * Math.cos(a), 0.5 + (r * Math.sin(a)) / tall]
  }))

/** a hand fan: slices that meet below the sheet, equally wide at half height */
function fan(n: number): Shape[] {
  const ray = (k: number): Point => [0.5 + (k === 0 ? -9 : k === n ? 9 : (k / n - 0.5) * 2), 1.35 - 0.85 * 2]
  return Array.from({ length: n }, (_, k) => cut([[0.5, 1.35], ray(k), ray(k + 1)]))
}
/** the part of a shape that lies on the sheet (Sutherland-Hodgman) */
function cut(shape: Shape): Shape {
  const sides: [(p: Point) => number][] = [[(p) => p[0]], [(p) => 1 - p[0]], [(p) => p[1]], [(p) => 1 - p[1]]]
  return sides.reduce<Shape>((s, [inside]) => {
    const out: Shape = []
    s.forEach((p, i) => {
      const q = s[(i + 1) % s.length]
      const [a, b] = [inside(p), inside(q)]
      if (a >= 0) out.push(p)
      if (a >= 0 !== b >= 0) out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)])
    })
    return out
  }, shape)
}

export function shapes(id: LayoutId, count: number, tall: number): Shape[] {
  const n = Math.min(MAX_IN_LAYOUT, Math.max(2, count))
  return { ribbon, stairs, weave, kite, marigold, fan }[id](n, tall)
}

export type Box = { x: number; y: number; w: number; h: number }
export function boxOf(s: Shape): Box {
  const xs = s.map((p) => p[0])
  const ys = s.map((p) => p[1])
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
/** the shape as a CSS clip-path inside its own box */
export const clipOf = (s: Shape, b: Box) => `polygon(${s.map(([x, y]) => `${(((x - b.x) / b.w) * 100).toFixed(2)}% ${(((y - b.y) / b.h) * 100).toFixed(2)}%`).join(',')})`
