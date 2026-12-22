// The moving waves of the welcome page (WelcomeAuth.tsx). "Haat milao" = join hands: three waves in rickshaw colours run
// together, and a garland of marigold badges, one per part of the app, travels along the top one (owner, 23 Dec).
// Each wave is wide at one end and narrow at the other, like cloth, and they turn as you go between the forms:
//   away    off screen, behind the opening
//   signin  across the screen; the last one opens to the right
//   signup  falling down the right side
// The page with the form is drawn here too, as one shape with a curved edge, so it bends while it comes in: it lies below
// the waves on phones and to the right of them on wider screens.
// One loop works out the curves and writes them straight to the SVG, so React never re-renders. The last shape is
// remembered outside the component, so another page's scene carries on from it.
import { useEffect, useRef, type RefObject } from 'react'
import { PARTS } from './navItems'
import { Petals } from './PetalBadge'
import './welcome-auth.css'

export type Pose = 'away' | 'signin' | 'signup'

const MOVE_MS = 1150
const STAGGER_MS = 80

// One wave = its two long edges, each a curve from start to end: x y, two handles, x y (x in screen widths, y in heights of
// the coloured part). In all poses the start is the left or top end, so each end takes the short way to its next place.
const WAVES: Record<Pose, number[][][]> = {
  away: [
    [
      [-1.5, 1.5, -1.1, 2.4, -0.7, 3.1, 0.1, 3.9],
      [-2.1, 1.7, -1.6, 2.8, -1.1, 3.6, -0.2, 4.4],
    ],
    [
      [-1.7, 1.6, -1.3, 2.6, -0.9, 3.3, 0, 4.1],
      [-2.1, 1.8, -1.6, 2.9, -1.1, 3.7, -0.2, 4.5],
    ],
    [
      [-1.9, 1.7, -1.4, 2.7, -1, 3.5, -0.1, 4.3],
      [-2.2, 1.9, -1.7, 3, -1.2, 3.8, -0.3, 4.6],
    ],
  ],
  signin: [
    [
      [-0.1, 0.36, 0.3, 0.1, 0.56, 0.66, 1.1, 0.06],
      [-0.1, 0.66, 0.3, 0.36, 0.6, 0.94, 1.1, 0.5],
    ],
    [
      [-0.1, 0.52, 0.32, 0.24, 0.6, 0.82, 1.1, 0.3],
      [-0.1, 0.64, 0.32, 0.36, 0.62, 0.95, 1.1, 0.54],
    ],
    [
      [-0.1, 0.61, 0.32, 0.34, 0.62, 0.92, 1.1, 0.46],
      [-0.1, 0.65, 0.34, 0.39, 0.64, 1.06, 1.1, 0.74],
    ],
  ],
  // turned a quarter to the right, so the upper edge becomes the right one
  signup: [
    [
      [0.74, -0.1, 0.78, 0.3, 1.06, 0.36, 1.02, 1.15],
      [0.36, -0.1, 0.48, 0.42, 0.88, 0.4, 0.8, 1.15],
    ],
    [
      [0.76, -0.1, 0.8, 0.28, 1.09, 0.34, 1.08, 1.15],
      [0.58, -0.1, 0.66, 0.36, 1, 0.38, 0.93, 1.15],
    ],
    [
      [0.95, -0.1, 0.94, 0.2, 1.2, 0.24, 1.3, 1.15],
      [0.72, -0.1, 0.77, 0.3, 1.07, 0.35, 1.04, 1.15],
    ],
  ],
}
const COLOURS = ['one', 'two', 'three'] // their colours change with the page (welcome-auth.css)
const BADGES = PARTS.filter((p) => p.sec !== 'sec-points') // six flowers: enough to show the app, not a crowd
const LAP_MS = 75_000 // how long a flower takes from one end of the garland to the other
const BEND: Record<Pose, number> = { away: 40, signin: -16, signup: 12 } // px, the page's top edge

const ease = (t: number) => 1 - (1 - t) ** 3 * (1 + 1.2 * t) // quick start, soft landing
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** where a curve (start, two handles, end) is at u, 0 to 1 */
const along = (a: number, b: number, c: number, d: number, u: number) =>
  (1 - u) ** 3 * a + 3 * (1 - u) ** 2 * u * b + 3 * (1 - u) * u * u * c + u ** 3 * d

// what is on screen now
type Look = { waves: number[][][]; edge: number; bend: number }
let now: Look | null = null

/** `sheet`: the part of the page the curved edge must meet; the waves fill the space above it (wide screens: beside it). */
export function RibbonScene({ pose, sheet }: { pose: Pose; sheet: RefObject<HTMLElement | null> }) {
  const svg = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const el = svg.current
    const target = sheet.current
    if (!el || !target) return
    const bands = [...el.querySelectorAll<SVGPathElement>('[data-band]')]
    const page = el.querySelector<SVGPathElement>('[data-page]')!
    const thread = el.querySelector<SVGPathElement>('[data-thread]')!
    const badges = [...el.querySelectorAll<SVGGElement>('[data-badge]')]
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches // the moves still play (owner), the sway does not

    let w = 0
    let h = 0
    let side = false // the form stands beside the waves
    let top = 0 // where the form starts: from the top, or from the left when it stands beside
    const measure = () => {
      w = el.clientWidth
      h = el.clientHeight
      side = w >= 768
      top = side ? target.offsetLeft : target.offsetTop
    }
    measure()
    const sizes = new ResizeObserver(measure)
    sizes.observe(el)
    sizes.observe(target)

    const goal = WAVES[pose]
    const from: Look = now ?? { waves: WAVES.away, edge: (side ? w : h) * 1.12, bend: BEND.away }
    const start = performance.now()
    const at = (t: number, delay = 0) =>
      ease(Math.min(1, Math.max(0, (t - start - delay) / MOVE_MS)))

    let raf = 0
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      if (scrollY > h) return // scrolled past: nothing to draw
      const p = at(t)
      const edge = mix(from.edge, pose === 'away' ? (side ? w : h) * 1.12 : top, p)
      // while it moves, the edge also bows, as if pulled up by the waves
      const bend = mix(from.bend, BEND[pose], p) + Math.sin(Math.PI * p) * 26
      const waves = goal.map((edges, k) => {
        const q = at(t, k * STAGGER_MS)
        const out = Math.sin(Math.PI * q) * 0.55 // the ends swing round outside the screen, so they are never seen
        return edges.map((g, e) =>
          g.map((v, n) => mix(from.waves[k][e][n], v, q) + (n < 2 ? -out : n > 5 ? out : 0)),
        )
      })
      now = { waves, edge, bend }

      const tall = side ? h * 0.9 : Math.max(200, top) // the waves' own height unit: steady while the page rises
      const wide = side ? top * 1.06 : w
      const x = (v: number) => v * wide
      const y = (v: number) => v * tall
      waves.forEach(([a, b], k) => {
        const sway = calm ? 0 : Math.sin(t / 1900 + k * 0.8) * 0.03
        const at2 = (r: number[], n: number, s = 0) =>
          `${x(r[n]).toFixed(1)} ${y(r[n + 1] + s).toFixed(1)}`
        // along one edge, across the end, and back along the other
        bands[k].setAttribute(
          'd',
          `M${at2(a, 0)}C${at2(a, 2, sway)} ${at2(a, 4, -sway)} ${at2(a, 6)}L${at2(b, 6)}C${at2(b, 4, -sway * 1.4)} ${at2(b, 2, sway * 0.6)} ${at2(b, 0)}Z`,
        )
      })
      // the garland hangs along the middle of the first wave
      const sway = calm ? 0 : Math.sin(t / 1900) * 0.03
      const m = waves[0][0].map((v, n) => (v + waves[0][1][n]) / 2 + (n === 3 ? sway : n === 5 ? -sway : 0))
      thread.setAttribute('d', `M${x(m[0])} ${y(m[1])}C${x(m[2])} ${y(m[3])} ${x(m[4])} ${y(m[5])} ${x(m[6])} ${y(m[7])}`)
      const size = side ? 1.25 : 0.82
      badges.forEach((b, i) => {
        const u = (i / badges.length + (calm ? 0.06 : t / LAP_MS)) % 1
        b.setAttribute(
          'transform',
          `translate(${x(along(m[0], m[2], m[4], m[6], u)).toFixed(1)} ${y(along(m[1], m[3], m[5], m[7], u)).toFixed(1)}) scale(${size})`,
        )
      })
      if (side)
        page.setAttribute(
          'd',
          `M${(edge - bend * 0.4).toFixed(1)} 0C${(edge + bend * 1.6).toFixed(1)} ${h * 0.3} ${(edge - bend * 2).toFixed(1)} ${h * 0.7} ${edge.toFixed(1)} ${h}H${w + 2}V0Z`,
        )
      else page.setAttribute(
        'd',
        `M0 ${edge.toFixed(1)}C${w * 0.3} ${(edge - bend).toFixed(1)} ${w * 0.7} ${(edge + bend * 0.6).toFixed(1)} ${w} ${(edge - bend * 0.4).toFixed(1)}V${h + 2}H0Z`,
      )
    }
    frame(start)
    return () => {
      cancelAnimationFrame(raf)
      sizes.disconnect()
    }
  }, [pose, sheet])

  return (
    <svg ref={svg} className="ribbon-scene" aria-hidden>
      <defs>
        {COLOURS.map((c) => (
          <linearGradient key={c} id={`wave-${c}`} x1="0" y1="0" x2="1" y2="0.6">
            <stop className={`wave-${c}-a`} offset="0" />
            <stop className={`wave-${c}-b`} offset="1" />
          </linearGradient>
        ))}
      </defs>
      {COLOURS.map((c) => (
        <path key={c} data-band="" fill={`url(#wave-${c})`} />
      ))}
      <path data-thread="" className="ribbon-thread" />
      {BADGES.map((b) => (
        <g key={b.label} data-badge="" className={b.sec}>
          <Petals icon={b.icon} />
        </g>
      ))}
      <path data-page="" className="ribbon-page" />
    </svg>
  )
}
