// Liquid theme lens on the welcome page: a soft liquid blob follows the mouse (or your finger while you
// touch the screen) and shows the page in the *other* theme inside it: dark if the page is light,
// light if it is dark. Only a peek: the saved theme never changes.
// - `children` is a second copy of the page, wrapped in data-scope="dark|light" (theme CSS in index.css
//   works inside that attribute), inert and see-through to taps, cut to the blob with clip-path.
// - The blob is a few drops that melt into each other (src/lib/lens.ts): one follows the pointer on a
//   soft spring, three slosh about inside it so the edge keeps flowing, and two trail behind on looser
//   springs, so moving pulls out a tail that flows back in when you stop.
// - Over its edge: clear glass (a thin bright rim lit from the top left, a faint inner glow, a faint
//   shadow outside). No round highlight spot: with it the blob looked like a camera lens.
// - Phones: a tap on a button or link never opens it (so Sign in / Sign up stay easy to press);
//   it opens once the finger moves or rests a moment on the page.
// - Plays even with "reduce motion" on (as the rest of the welcome page, welcome.css): the owner's
//   computer has it on, and a still blob is just a circle. Never frosted (owner: glass must stay clear). Drawn with layered
//   thin strokes cut to inside / outside the blob, not SVG blur filters (lighter to redraw each frame).
// `off` closes it (while leaving for the sign-in page).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { gooContours, smoothPath, type Drop, type Pt } from '../lib/lens'

// the sloshing drops: speed (rad/s, minus = the other way), start angle, distance and its swing
// (share of the blob scale), and size
const SLOSH = [
  { speed: 0.55, phase: 0, reach: 0.6, wob: 0.22, r: 0.56 },
  { speed: -0.75, phase: 2.4, reach: 0.62, wob: 0.2, r: 0.42 },
  { speed: 0.35, phase: 4.1, reach: 0.5, wob: 0.15, r: 0.34 },
]

const otherTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')

export function ThemeLens({ children, off = false }: { children: ReactNode; off?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const offRef = useRef(off)
  const [scope, setScope] = useState(otherTheme)
  useEffect(() => {
    offRef.current = off
  }, [off])

  // follow theme changes (e.g. the phone switching to dark while "system" is chosen)
  useEffect(() => {
    const mo = new MutationObserver(() => setScope(otherTheme()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])

  useEffect(() => {
    const wrap = wrapRef.current
    const svg = svgRef.current
    if (!wrap || !svg) return
    const paths = [...svg.querySelectorAll<SVGPathElement>('[data-lens-path]')]
    const outside = svg.querySelector<SVGPathElement>('[data-lens-out]')!
    const shine = svg.querySelector<SVGLinearGradientElement>('#lens-shine')!
    const size = () => (innerWidth >= 768 ? 60 : 54) // blob scale (laptops only a little bigger than phones)
    // the pointer, the main drop (spring), and the two trailing drops (looser springs)
    const p = { x: -999, y: -999 }
    const main = { x: -999, y: -999, vx: 0, vy: 0 }
    const tails = [
      { x: -999, y: -999, vx: 0, vy: 0, k: 0.035, damp: 0.86, r: 0.56 },
      { x: -999, y: -999, vx: 0, vy: 0, k: 0.022, damp: 0.88, r: 0.38 },
    ]
    let grow = 0 // 0 = closed, 1 = open
    let want = 0
    let shown = false

    const aim = (x: number, y: number, jump: boolean) => {
      p.x = x
      p.y = y
      if (jump || grow < 0.02) {
        for (const d of [main, ...tails]) {
          d.x = x
          d.y = y
          d.vx = d.vy = 0
        }
      }
    }
    const onMouse = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || offRef.current) return
      aim(e.clientX, e.clientY, false)
      want = 1
    }
    const onLeave = () => (want = 0)
    // touch: open while a finger is down (touch events keep coming while the page scrolls), but only
    // after it moves 10 px or rests 220 ms, and never for a touch that starts on a button or link
    const touch = { x: 0, y: 0, skip: false, timer: 0 }
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0]
      if (!t || offRef.current) return
      if (e.type === 'touchstart') {
        const el = e.target instanceof Element ? e.target : null
        touch.skip = Boolean(el?.closest('a, button, input, label, [role="button"]'))
        touch.x = t.clientX
        touch.y = t.clientY
        aim(t.clientX, t.clientY, true)
        clearTimeout(touch.timer)
        if (!touch.skip) touch.timer = window.setTimeout(() => (want = 1), 220)
        return
      }
      if (touch.skip) return
      aim(t.clientX, t.clientY, false)
      if (Math.hypot(t.clientX - touch.x, t.clientY - touch.y) > 10) want = 1
    }
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length) return
      clearTimeout(touch.timer)
      want = 0
    }
    addEventListener('pointermove', onMouse, { passive: true })
    addEventListener('pointerdown', onMouse, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeave)
    addEventListener('blur', onLeave)
    addEventListener('touchstart', onTouch, { passive: true })
    addEventListener('touchmove', onTouch, { passive: true })
    addEventListener('touchend', onTouchEnd, { passive: true })
    addEventListener('touchcancel', onTouchEnd, { passive: true })

    const spring = (d: { x: number; y: number; vx: number; vy: number }, tx: number, ty: number, k: number, damp: number, dt: number) => {
      const dm = Math.pow(damp, dt)
      d.vx = (d.vx + (tx - d.x) * k * dt) * dm
      d.vy = (d.vy + (ty - d.y) * k * dt) * dm
      d.x += d.vx * dt
      d.y += d.vy * dt
    }

    let raf = 0
    let prev = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(now - prev, 50) / 16
      prev = now
      if (offRef.current) want = 0
      // opening pops a little past full size, like a drop landing; closing just shrinks
      grow += (want - grow) * (1 - Math.pow(want ? 0.86 : 0.8, dt))
      if (!want && grow < 0.01) grow = 0

      spring(main, p.x, p.y, 0.15, 0.7, dt)
      spring(tails[0], main.x, main.y, tails[0].k, tails[0].damp, dt)
      spring(tails[1], tails[0].x, tails[0].y, tails[1].k, tails[1].damp, dt)

      const show = grow > 0
      if (show !== shown) {
        shown = show
        wrap.style.visibility = show ? 'visible' : 'hidden'
        svg.style.visibility = show ? 'visible' : 'hidden'
      }
      if (show) {
        const t = now / 1000
        const R = size() * grow
        const drops: Drop[] = [{ x: main.x, y: main.y, r: R * 0.82 }]
        // three uneven drops circling the main one at different speeds (one the other way round):
        // they push out soft bulges that keep changing, so the blob never settles into a circle
        // (measured: 15-60% wider one way than the other, always one piece)
        for (const d of SLOSH) {
          const a = t * d.speed + d.phase
          const reach = R * (d.reach + d.wob * Math.sin(t * 1.1 + d.phase * 3))
          drops.push({ x: main.x + Math.cos(a) * reach, y: main.y + Math.sin(a) * reach, r: R * d.r })
        }
        for (const d of tails) drops.push({ x: d.x, y: d.y, r: R * d.r })
        const loops = gooContours(drops, innerWidth < 768 ? 5 : 6)
        if (loops.length) {
          // the copy is cut in its own box's coordinates; the rim is drawn in the screen's
          const box = wrap.getBoundingClientRect()
          const local = loops.map((l) => l.map(([x, y]): Pt => [x - box.left, y - box.top]))
          wrap.style.clipPath = `path('${smoothPath(local)}')`
          const d = smoothPath(loops)
          for (const el of paths) el.setAttribute('d', d)
          // the whole screen minus the blob (even-odd): where the shadow may show
          outside.setAttribute('d', `M-50 -50H${innerWidth + 50}V${innerHeight + 50}H-50Z${d}`)
          // light from the top left of the blob
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
          for (const l of loops)
            for (const [x, y] of l) {
              if (x < x0) x0 = x
              if (y < y0) y0 = y
              if (x > x1) x1 = x
              if (y > y1) y1 = y
            }
          shine.setAttribute('x1', String(x0))
          shine.setAttribute('y1', String(y0))
          shine.setAttribute('x2', String(x1))
          shine.setAttribute('y2', String(y1))
        }
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('pointermove', onMouse)
      removeEventListener('pointerdown', onMouse)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      removeEventListener('blur', onLeave)
      removeEventListener('touchstart', onTouch)
      removeEventListener('touchmove', onTouch)
      removeEventListener('touchend', onTouchEnd)
      removeEventListener('touchcancel', onTouchEnd)
    }
  }, [])

  return (
    <>
      {/* the copy of the page in the other theme, cut to the blob */}
      <div ref={wrapRef} data-scope={scope} className="lens-copy" inert aria-hidden>
        {children}
      </div>
      {/* the clear glass over the blob's edge */}
      <svg ref={svgRef} className="lens-rim" aria-hidden>
        <defs>
          <linearGradient id="lens-shine" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" stopOpacity="1" />
            <stop offset="0.42" stopColor="#fff" stopOpacity="0.18" />
            <stop offset="0.7" stopColor="#fff" stopOpacity="0.08" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.75" />
          </linearGradient>
          {/* only inside the blob (glow) / only outside it (shadow) */}
          <clipPath id="lens-inside">
            <path data-lens-path />
          </clipPath>
          <clipPath id="lens-outside">
            <path data-lens-out clipRule="evenodd" />
          </clipPath>
        </defs>
        {/* a soft shadow just outside the edge, a little lower, so the blob floats over the page */}
        <g clipPath="url(#lens-outside)" fill="none" stroke="#000">
          <g transform="translate(0 3)">
            <path data-lens-path strokeWidth="12" strokeOpacity="0.035" />
            <path data-lens-path strokeWidth="5" strokeOpacity="0.05" />
          </g>
        </g>
        {/* light bending through the liquid glass: a glow along the inside of the edge */}
        <g clipPath="url(#lens-inside)" fill="none" stroke="#fff">
          <path data-lens-path strokeWidth="10" strokeOpacity="0.06" />
          <path data-lens-path strokeWidth="4" strokeOpacity="0.12" />
        </g>
        {/* the crisp rim, brightest where the light hits, with a fine dark line for contrast */}
        <path data-lens-path fill="none" stroke="url(#lens-shine)" strokeWidth="1.6" />
        <path data-lens-path fill="none" stroke="#000" strokeOpacity="0.2" strokeWidth="0.6" />
      </svg>
    </>
  )
}
