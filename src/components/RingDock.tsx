// The home ring and the eight buttons start big. Once you start scrolling to the feed, the buttons fly into the
// ring, the ring shrinks to the top corner and becomes a small turning ring, and the feed moves up into the room.
// Back at the top (or tapping the corner ring) plays it backwards. It is one animation that always finishes, so a
// held or slow finger never leaves it half folded. Motion plays even with "reduce motion" on (owner's choice).
// Parts to fold are marked with data-fold="ring" (one) and data-fold="button".
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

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
    // two different points (24 and 4 px), so it cannot flicker between the two states
    const onScroll = () => setDocked((on) => window.scrollY > (on ? 4 : 24))
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    // the browser must not move the scroll to "keep my place" when the ring's room closes
    document.documentElement.style.overflowAnchor = document.body.style.overflowAnchor = 'none'
    return () => {
      window.removeEventListener('scroll', onScroll)
      document.documentElement.style.overflowAnchor = document.body.style.overflowAnchor = ''
    }
  }, [])

  useLayoutEffect(() => {
    const el = hero.current
    const inner = el?.firstElementChild as HTMLElement | null
    const ring = el?.querySelector<HTMLElement>('[data-fold="ring"]')
    const d = dock.current
    if (!el || !inner || !ring || !d) return
    const buttons = [...el.querySelectorAll<HTMLElement>('[data-fold="button"]')]
    if (docked) {
      // offsetTop/Left ignore transforms: the places things are without the fold
      const box = el.getBoundingClientRect()
      const centre = (n: HTMLElement) => ({ x: box.left + n.offsetLeft + n.offsetWidth / 2, y: box.top + n.offsetTop + n.offsetHeight / 2 })
      const from = centre(ring)
      const to = { x: d.offsetLeft + d.offsetWidth / 2, y: d.offsetTop + d.offsetHeight / 2 }
      const moves = buttons.map((b) => ({ b, c: centre(b) }))
      el.style.height = `${inner.offsetHeight}px`
      void el.offsetHeight // the browser needs a starting height to animate from
      el.style.height = '0px'
      ring.style.transform = `translate3d(${to.x - from.x}px, ${to.y - from.y}px, 0) scale(${d.offsetWidth / Math.min(ring.offsetWidth, 340)})`
      ring.style.opacity = '0'
      moves.forEach(({ b, c }, i) => {
        b.style.transitionDelay = `${i * 15}ms`
        b.style.transform = `translate3d(${from.x - c.x}px, ${from.y - c.y}px, 0) scale(0.2)`
        b.style.opacity = '0'
      })
    } else if (el.style.height) {
      el.style.height = `${inner.offsetHeight}px`
      for (const n of [ring, ...buttons]) n.style.transform = n.style.opacity = ''
    }
  }, [docked])

  return (
    <>
      <div
        ref={hero}
        className={`ring-hero relative z-20 ${docked ? 'is-folded' : ''}`}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && !docked) e.currentTarget.style.height = ''
        }}
      >
        <div className="flow-root">{children}</div>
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
