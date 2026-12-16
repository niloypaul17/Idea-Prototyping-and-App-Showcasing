// The home ring and the eight buttons start big. As you scroll down to the feed, the buttons fold into the ring one
// after another, then the ring shrinks and travels to the top corner, where it becomes a small turning ring. Scrolling
// up (or tapping it) plays the same thing backwards. It follows your finger: the positions come from the scroll.
// Only transform and opacity change. Motion plays even with "reduce motion" on (owner's choice, design guide).
// Parts to fold are marked with data-fold="ring" (one) and data-fold="button".
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { foldProgress, stagger } from '../lib/orbit'

// Own animation: the browser's smooth scroll jumps when the device has animations off.
function glideToTop(ms = 450) {
  const from = window.scrollY
  const t0 = performance.now()
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / ms)
    window.scrollTo(0, from * (1 - k) ** 3)
    if (k < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

export function RingDock({ children }: { children: ReactNode }) {
  const hero = useRef<HTMLDivElement>(null)
  const dock = useRef<HTMLButtonElement>(null)
  const [docked, setDocked] = useState(false)

  useEffect(() => {
    const el = hero.current
    if (!el) return
    let raf = 0
    let shown = -1
    // what is drawn chases the scroll, so a mouse wheel that jumps in steps (Windows animations off) still glides
    const apply = () => {
      raf = 0
      const box = el.getBoundingClientRect()
      const target = foldProgress(box.top, box.height)
      shown = shown < 0 || Math.abs(target - shown) < 0.004 ? target : shown + (target - shown) * 0.18
      if (shown !== target) raf = requestAnimationFrame(apply)
      const p = shown
      setDocked(p > 0.92)
      // offsetTop/Left ignore transforms, so these are the places things would be without the fold
      const centre = (n: HTMLElement) => ({ x: box.left + n.offsetLeft + n.offsetWidth / 2, y: box.top + n.offsetTop + n.offsetHeight / 2 })
      const ring = el.querySelector<HTMLElement>('[data-fold="ring"]')
      const d = dock.current
      if (!ring || !d) return
      const from = centre(ring)
      // the dock's own transform (it starts small and high) must not count, so read its layout place
      const to = { x: d.offsetLeft + d.offsetWidth / 2, y: d.offsetTop + d.offsetHeight / 2 }
      // the ring holds its place under the top bar while the page scrolls under it, then flies to the corner
      const start = { x: from.x, y: 72 + ring.offsetTop + ring.offsetHeight / 2 }
      const q = Math.min(1, Math.max(0, (p - 0.2) / 0.8))
      const e = q * q * (3 - 2 * q)
      const shrink = d.offsetWidth / Math.min(ring.offsetWidth, 340)
      const at = p ? { x: start.x + (to.x - start.x) * e, y: start.y + (to.y - start.y) * e } : from
      const buttons = [...el.querySelectorAll<HTMLElement>('[data-fold="button"]')].map((b) => ({ b, c: centre(b) }))
      ring.style.transform = p ? `translate3d(${at.x - from.x}px, ${at.y - from.y}px, 0) scale(${1 + (shrink - 1) * e})` : ''
      ring.style.opacity = String(p < 0.85 ? 1 : Math.max(0, (1 - p) / 0.15))
      buttons.forEach(({ b, c }, i) => {
        const t = stagger(p, i)
        b.style.transform = t ? `translate3d(${(at.x - c.x) * t}px, ${(at.y - c.y) * t}px, 0) scale(${1 - 0.8 * t})` : ''
        b.style.opacity = String(1 - t * t * t)
      })
      // half-folded things float over the feed: they must not catch its taps
      el.style.pointerEvents = p > 0.15 ? 'none' : ''
      el.style.visibility = p >= 1 ? 'hidden' : ''
    }
    const onScroll = () => {
      raf ||= requestAnimationFrame(apply)
    }
    apply()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  return (
    <>
      <div ref={hero} className="relative z-20">
        {children}
      </div>
      <button
        ref={dock}
        type="button"
        aria-label="Show the community ring"
        aria-hidden={!docked}
        tabIndex={docked ? 0 : -1}
        onClick={() => glideToTop()}
        className={`ring-dock glass-strong fixed right-3 top-[calc(68px+env(safe-area-inset-top))] z-[850] grid size-12 place-items-center rounded-full md:right-6 md:top-4 ${docked ? 'is-on' : ''}`}
      >
        <svg viewBox="0 0 48 48" className="size-9" aria-hidden>
          <g className="ring-dock-spin" style={{ transformOrigin: '24px 24px' }}>
            <circle cx="24" cy="24" r="19" fill="none" stroke="var(--color-accent-strong)" strokeWidth="1.5" strokeDasharray="2 5" strokeLinecap="round" />
            {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
              <circle key={n} cx={24 + 19 * Math.cos((n * Math.PI) / 4)} cy={24 + 19 * Math.sin((n * Math.PI) / 4)} r="2.2" fill="var(--color-accent-strong)" />
            ))}
          </g>
          <circle cx="24" cy="24" r="8" fill="var(--color-accent-strong)" opacity="0.15" />
          <circle cx="24" cy="24" r="3.4" fill="var(--color-accent-strong)" />
        </svg>
      </button>
    </>
  )
}
