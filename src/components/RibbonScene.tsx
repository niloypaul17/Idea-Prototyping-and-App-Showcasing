// The moving ribbons at the top of the welcome and sign-in pages on phones. "Haat milao" = join hands, so there are two
// slim ribbons, one per person (green from the left, gold from the right), over one wide soft shape in the background's
// own colour. Kept to that on purpose: six bright stripes were too much (owner, 22 Dec).
//   away    off screen, behind the opening
//   welcome they meet and cross once, like a handshake
//   signin  side by side
//   signup  opening upwards
// The page below is drawn here too, as one shape with a curved top edge, so it bends while it rises.
// One loop works out the curves and writes them straight to the SVG, so React never re-renders. The last shape is
// remembered outside the component: the next page's scene carries on from it, so the ribbons flow between pages.
import { useEffect, useRef, type RefObject } from 'react'
import './phone-welcome.css'

export type Pose = 'away' | 'welcome' | 'signin' | 'signup'

const COUNT = 3 // the soft shape behind, the green ribbon, the gold ribbon
const MOVE_MS = 1050
const STAGGER_MS = 65

// One ribbon = a curve: x0 y0, two handles, x1 y1 (x in screen widths, y in heights of the coloured part), then its width
// in screen widths. Gold comes from the right. Which end is the start is chosen so that each end takes the short way to
// its next place; otherwise a ribbon folds into a stub on the way.
const turned = ([x0, y0, a, b, c, d, x1, y1, w]: number[]) => [x1, y1, c, d, a, b, x0, y0, w]
function shape(pose: Pose, k: number): number[] {
  const side = k === 2 ? 1 : 0
  const soft = k === 0
  const flip = (x: number) => (side ? 1 - x : x)
  switch (pose) {
    case 'away':
      return [flip(-1.7), 1.9, flip(-1.2), 1.6, flip(-0.8), 1.1, flip(-0.5), 0.8, soft ? 0.4 : 0.06]
    case 'welcome':
      return soft
        ? [flip(-0.3), 1.05, flip(0.3), 1.1, flip(0.55), 0.35, flip(1.3), 0.3, 0.34]
        : [flip(-0.15), 0.86, flip(0.38), 0.9, flip(0.58), 0.34, flip(1.15), 0.42, 0.042]
    case 'signin': {
      if (soft) return [-0.3, 0.5, 0.3, 0.2, 0.65, 0.8, 1.3, 0.38, 0.4]
      const line = [-0.15, 0.4 + side * 0.085, 0.3, 0.2 + side * 0.085, 0.62, 0.62 + side * 0.085, 1.15, 0.32 + side * 0.085, 0.042]
      return side ? turned(line) : line
    }
    case 'signup': {
      if (soft) return [0.68, -0.3, 0.62, 0.42, 1.05, 0.62, 0.95, 1.3, 0.42]
      const line = [0.86 + side * 0.09, 1.25, 0.98 + side * 0.09, 0.62, 0.52 + side * 0.09, 0.45, 0.62 + side * 0.09, -0.2, 0.042]
      return side ? line : turned(line)
    }
  }
}
const BEND: Record<Pose, number> = { away: 40, welcome: 10, signin: -10, signup: 10 } // px, the page's top edge

const ease = (t: number) => 1 - (1 - t) ** 3 * (1 + 1.2 * t) // quick start, soft landing
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// what is on screen now, shared by both pages
type Look = { ribbons: number[][]; edge: number; bend: number }
let now: Look | null = null

/** `sheet`: the part of the page the curved edge must meet; the ribbons fill the space above it. */
export function RibbonScene({ pose, sheet }: { pose: Pose; sheet: RefObject<HTMLElement | null> }) {
  const svg = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const el = svg.current
    const target = sheet.current
    if (!el || !target) return
    const bands = [...el.querySelectorAll<SVGPathElement>('[data-band]')]
    const page = el.querySelector<SVGPathElement>('[data-page]')!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches // the moves still play (owner), the sway does not

    let w = 0
    let h = 0
    let top = 0
    const measure = () => {
      w = el.clientWidth
      h = el.clientHeight
      top = target.offsetTop
    }
    measure()
    const sizes = new ResizeObserver(measure)
    sizes.observe(el)
    sizes.observe(target)

    const goal = Array.from({ length: COUNT }, (_, k) => shape(pose, k))
    const from: Look = now ?? { ribbons: Array.from({ length: COUNT }, (_, k) => shape('away', k)), edge: h * 1.12, bend: BEND.away }
    const start = performance.now()
    const at = (t: number, delay = 0) => ease(Math.min(1, Math.max(0, (t - start - delay) / MOVE_MS)))

    let raf = 0
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      if (scrollY > h) return // scrolled past: nothing to draw
      const p = at(t)
      const edge = mix(from.edge, pose === 'away' ? h * 1.12 : top, p)
      // while it moves, the edge also bows, as if pulled up by the ribbons
      const bend = mix(from.bend, BEND[pose], p) + Math.sin(Math.PI * p) * 14
      const ribbons = goal.map((g, k) => g.map((v, n) => mix(from.ribbons[k][n], v, at(t, k * STAGGER_MS))))
      now = { ribbons, edge, bend }

      const tall = Math.max(200, top) // the ribbons' own height unit: steady while the page rises
      ribbons.forEach((r, k) => {
        const sway = calm ? 0 : Math.sin(t / 2600 + k * 0.7) * 0.014
        const x = (n: number) => (r[n] * w).toFixed(1)
        const y = (n: number, s = 0) => ((r[n] + s) * tall).toFixed(1)
        const d = `M${x(0)} ${y(1)}C${x(2)} ${y(3, sway)} ${x(4)} ${y(5, -sway)} ${x(6)} ${y(7)}`
        bands[k].setAttribute('d', d)
        bands[k].setAttribute('stroke-width', (r[8] * w).toFixed(1))
      })
      page.setAttribute('d', `M0 ${edge.toFixed(1)}C${w * 0.3} ${(edge - bend).toFixed(1)} ${w * 0.7} ${(edge + bend * 0.6).toFixed(1)} ${w} ${(edge - bend * 0.4).toFixed(1)}V${h + 2}H0Z`)
    }
    frame(start)
    return () => {
      cancelAnimationFrame(raf)
      sizes.disconnect()
    }
  }, [pose, sheet])

  return (
    <svg ref={svg} className="ribbon-scene" aria-hidden>
      {['soft', 'green', 'gold'].map((c) => (
        <path key={c} data-band="" className={`ribbon-${c}`} fill="none" />
      ))}
      <path data-page="" className="ribbon-page" />
    </svg>
  )
}
