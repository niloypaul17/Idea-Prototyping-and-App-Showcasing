// The home ring and the eight buttons start big. When you scroll down to read the feed they scroll away and a
// small turning ring appears in the top corner; tap it (or scroll to the top) and you are back at the big ring.
// Only transform and opacity animate. Reduced motion: it simply appears and disappears.
import { useEffect, useRef, useState, type ReactNode } from 'react'

export function RingDock({ children }: { children: ReactNode }) {
  const hero = useRef<HTMLDivElement>(null)
  const [docked, setDocked] = useState(false)
  useEffect(() => {
    const el = hero.current
    if (!el) return
    const o = new IntersectionObserver(([e]) => setDocked(!e.isIntersecting), { rootMargin: '-72px 0px 0px 0px' })
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return (
    <>
      <div ref={hero}>{children}</div>
      <button
        type="button"
        aria-label="Show the community ring"
        aria-hidden={!docked}
        tabIndex={docked ? 0 : -1}
        onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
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
