// Liquid theme lens on the welcome page: a soft blob follows the mouse (or your finger while you touch
// the screen) and shows the page in the *other* theme inside it: dark if the page is light, light if
// it is dark. Only a peek: the saved theme never changes.
// How: `children` is a second copy of the page, wrapped in data-scope="dark|light" (theme CSS in
// index.css works inside that attribute), inert and see-through to taps, cut to the blob's outline
// with clip-path. The blob trails the pointer on a soft spring and stretches along the movement
// (shape maths in src/lib/lens.ts). A thin clear glass rim is drawn over its edge.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { lensPath, lensPoints, lensPolygon } from '../lib/lens'

const otherTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')

export function ThemeLens({ children }: { children: ReactNode }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const rimRef = useRef<SVGPathElement>(null)
  const shineRef = useRef<SVGPathElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [scope, setScope] = useState(otherTheme)

  // follow theme changes (e.g. the phone switching to dark while "system" is chosen)
  useEffect(() => {
    const mo = new MutationObserver(() => setScope(otherTheme()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])

  useEffect(() => {
    const wrap = wrapRef.current
    const rim = rimRef.current
    const shine = shineRef.current
    const svg = svgRef.current
    if (!wrap || !rim || !shine || !svg) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const size = () => (innerWidth >= 1024 ? 118 : innerWidth >= 768 ? 100 : 84) // blob radius, px
    // x/y: where the blob is; tx/ty: where the pointer is; r: radius now; tr: radius wanted
    const s = { x: -999, y: -999, vx: 0, vy: 0, tx: -999, ty: -999, r: 0, tr: 0, shown: false }

    const aim = (x: number, y: number, jump: boolean) => {
      s.tx = x
      s.ty = y
      if (jump || s.r < 1) {
        s.x = x
        s.y = y
        s.vx = s.vy = 0
      }
    }
    // mouse: open while over the page
    const onMouse = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      aim(e.clientX, e.clientY, false)
      s.tr = size()
    }
    const onLeave = () => (s.tr = 0)
    // touch: open while a finger is down (touch events keep coming while the page scrolls)
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0]
      if (!t) return
      aim(t.clientX, t.clientY, e.type === 'touchstart')
      s.tr = size()
    }
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) s.tr = 0
    }
    addEventListener('pointermove', onMouse, { passive: true })
    addEventListener('pointerdown', onMouse, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeave)
    addEventListener('blur', onLeave)
    addEventListener('touchstart', onTouch, { passive: true })
    addEventListener('touchmove', onTouch, { passive: true })
    addEventListener('touchend', onTouchEnd, { passive: true })
    addEventListener('touchcancel', onTouchEnd, { passive: true })

    let raf = 0
    let prev = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(now - prev, 50) / 16
      prev = now
      // a soft spring: trails the pointer and overshoots a touch, like a drop of liquid
      if (still) {
        s.x = s.tx
        s.y = s.ty
      } else {
        const k = 0.16
        const damp = Math.pow(0.68, dt)
        s.vx = (s.vx + (s.tx - s.x) * k * dt) * damp
        s.vy = (s.vy + (s.ty - s.y) * k * dt) * damp
        s.x += s.vx * dt
        s.y += s.vy * dt
      }
      s.r += (s.tr - s.r) * (1 - Math.pow(still ? 0.6 : 0.82, dt))
      if (s.tr === 0 && s.r < 0.6) s.r = 0

      const show = s.r > 0
      if (show !== s.shown) {
        s.shown = show
        wrap.style.visibility = show ? 'visible' : 'hidden'
        svg.style.visibility = show ? 'visible' : 'hidden'
      }
      if (show) {
        const t = now / 1000
        const box = wrap.getBoundingClientRect()
        const pts = lensPoints(s.x - box.left, s.y - box.top, s.r, s.vx, s.vy, t, !still)
        wrap.style.clipPath = lensPolygon(pts)
        const d = lensPath(lensPoints(s.x, s.y, s.r, s.vx, s.vy, t, !still))
        rim.setAttribute('d', d)
        shine.setAttribute('d', d)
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
      {/* the clear glass rim on the blob's edge: a fine bright line and a soft highlight */}
      <svg ref={svgRef} className="lens-rim" aria-hidden>
        <defs>
          <linearGradient id="lens-shine" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
            <stop offset="0.45" stopColor="#fff" stopOpacity="0.1" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.6" />
          </linearGradient>
        </defs>
        <path ref={rimRef} className="lens-edge" />
        <path ref={shineRef} className="lens-shine" stroke="url(#lens-shine)" />
      </svg>
    </>
  )
}
