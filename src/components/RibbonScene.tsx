// The moving ribbons at the top of the welcome and sign-in pages on phones. "Haat milao" = join hands, so there are two
// bundles of three ribbons, one per person (green from the left, warm from the right):
//   away    off screen, behind the opening
//   welcome they meet and cross like clasped hands
//   signin  woven together, side by side
//   signup  opening upwards
// The page below is drawn here too, as one shape with a curved top edge, so it bends while it rises.
// One loop works out the curves and writes them straight to the SVG, so React never re-renders. The last shape is
// remembered outside the component: the next page's scene carries on from it, so the ribbons flow between pages.
import { useEffect, useRef, type RefObject } from 'react'
import './phone-welcome.css'

export type Pose = 'away' | 'welcome' | 'signin' | 'signup'

const PER_SIDE = 3
const COUNT = PER_SIDE * 2
const MOVE_MS = 1050
const STAGGER_MS = 65
const COLOURS = ['#2b8a80', '#e8583b', '#6fb7a6', '#f2b53a', '#c4e4d8', '#f9cfa6'] // green, warm, green, warm...

// One ribbon = a curve: x0 y0, two handles, x1 y1 (x in screen widths, y in heights of the coloured part), then its width
// in screen widths. Ribbon k is on side k % 2, so the two sides are drawn in turn and weave over and under each other.
function shape(pose: Pose, k: number): number[] {
  const side = k % 2
  const i = Math.floor(k / 2)
  const flip = (x: number) => (side ? 1 - x : x)
  switch (pose) {
    case 'away':
      return [flip(-1.7), 2.3 - i * 0.3, flip(-1.2), 1.9 - i * 0.3, flip(-0.8), 1.2 - i * 0.3, flip(-0.5), 0.8 - i * 0.3, 0.34]
    case 'welcome':
      return [flip(-0.15), 1.08 - i * 0.15, flip(0.36), 1.06 - i * 0.14, flip(0.5), 0.16 + i * 0.15, flip(1.15), 0.24 + i * 0.15, 0.1]
    case 'signin':
      return [-0.15, 0.2 + k * 0.085, 0.3, 0.02 + k * 0.085, 0.62, 0.42 + k * 0.075, 1.15, 0.1 + k * 0.085, 0.085]
    case 'signup':
      return [0.74 + k * 0.1, 1.25, 0.84 + k * 0.08, 0.62, 0.42 + k * 0.1, 0.42, 0.34 + k * 0.13, -0.2, 0.1]
  }
}
const BEND: Record<Pose, number> = { away: 70, welcome: 16, signin: -14, signup: 14 } // px, the page's top edge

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
    const shades = [...el.querySelectorAll<SVGPathElement>('[data-shade]')]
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
      const bend = mix(from.bend, BEND[pose], p) + Math.sin(Math.PI * p) * 26
      const ribbons = goal.map((g, k) => g.map((v, n) => mix(from.ribbons[k][n], v, at(t, k * STAGGER_MS))))
      now = { ribbons, edge, bend }

      const tall = Math.max(200, top) // the ribbons' own height unit: steady while the page rises
      ribbons.forEach((r, k) => {
        const sway = calm ? 0 : Math.sin(t / 1900 + k * 0.7) * 0.022
        const x = (n: number) => (r[n] * w).toFixed(1)
        const y = (n: number, s = 0) => ((r[n] + s) * tall).toFixed(1)
        const d = `M${x(0)} ${y(1)}C${x(2)} ${y(3, sway)} ${x(4)} ${y(5, -sway)} ${x(6)} ${y(7)}`
        const wide = r[8] * w
        bands[k].setAttribute('d', d)
        bands[k].setAttribute('stroke-width', wide.toFixed(1))
        shades[k].setAttribute('d', d)
        shades[k].setAttribute('stroke-width', (wide + 9).toFixed(1))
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
      {COLOURS.map((c) => (
        <g key={c} fill="none">
          <path data-shade="" stroke="#04211e" strokeOpacity="0.28" />
          <path data-band="" stroke={c} />
        </g>
      ))}
      <path data-page="" className="ribbon-page" />
    </svg>
  )
}
