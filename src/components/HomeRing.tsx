// Home: the parts of the community as a slowly turning ring of icons around the logo, the same ring as
// the sign-in page (positions from src/lib/orbit.ts, look from auth.css). Every part is equal: tap an
// icon to open it; drag sideways to spin the ring (a drag never counts as a tap).
import { useEffect, useRef, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { Building2, BriefcaseBusiness, Dices, Gamepad2, HeartHandshake, Mountain, Wallet } from 'lucide-react'
import { AiGlyph } from './NowGlyphs'
import { LogoAssemble } from './LogoAssemble'
import { openAssistant } from './Assistant'
import { TO_LET } from './navItems'
import { orbitRadius, orbitSlot } from '../lib/orbit'
import './auth.css'

type Part = { label: string; icon: typeof Wallet; glyph?: boolean } & ({ to: string } | { onOpen: () => void })
const PARTS: Part[] = [
  { label: 'Help', icon: HeartHandshake, to: '/nearby' },
  { label: 'Games', icon: Gamepad2, to: '/games' },
  { label: 'Daily', icon: Dices, to: '/games/daily' },
  { label: 'Tours', icon: Mountain, to: '/tours' },
  { label: 'Jobs', icon: BriefcaseBusiness, to: '/opportunities' },
  { label: 'AI', icon: Wallet, glyph: true, onOpen: openAssistant },
  { label: 'Points', icon: Wallet, to: '/wallet' },
  { label: 'To-let', icon: Building2, to: TO_LET },
]
const DEG_PER_S = 10 // steady turn
// Phones: a small ring where nothing overlaps (owner, 16 Dec). Wider screens: open ring.
const sizes = (w: number) =>
  w < 768 ? { wide: 0.94, tall: 1.12, icon: 36, logo: 54, mark: 28, pad: 80 } : { wide: 1.16, tall: 0.95, icon: 40, logo: 62, mark: 32, pad: 84 }
const screenW = () => (typeof window === 'undefined' ? 390 : window.innerWidth)

function place(i: number, angle: number, r: number, tall: number) {
  const s = orbitSlot(i, PARTS.length, angle, r)
  return {
    transform: `translate(-50%, -50%) translate3d(${s.x.toFixed(1)}px, ${(s.y * tall).toFixed(1)}px, 0) scale(${s.scale.toFixed(3)})`,
    zIndex: s.z,
    opacity: s.opacity,
    back: s.depth <= 0.1, // back half: no label, so nothing sits on top of the icon below
  }
}

export function HomeRing() {
  const stage = useRef<HTMLDivElement>(null)
  const icons = useRef<(HTMLElement | null)[]>([])
  const st = useRef({ angle: 0, speed: DEG_PER_S, id: -1, x: 0, moved: false, last: 0 })

  useEffect(() => {
    let raf = 0
    let prev = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(now - prev, 50) / 1000
      prev = now
      const s = st.current
      if (s.id === -1 || !s.moved) { // a finger just resting on the ring does not stop it
        s.angle -= s.speed * dt
        s.speed += (DEG_PER_S - s.speed) * (1 - Math.pow(0.15, dt)) // coasts back to the steady turn
      }
      const { wide, tall } = sizes(window.innerWidth)
      const r = orbitRadius(window.innerWidth) * wide
      stage.current?.style.setProperty('--orbit-r', `${r}px`)
      icons.current.forEach((el, i) => {
        if (!el) return
        const p = place(i, s.angle, r, tall)
        el.style.transform = p.transform
        el.style.zIndex = String(p.zIndex)
        el.style.opacity = String(p.opacity)
        el.dataset.back = p.back ? '1' : '0'
      })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    // the finger can lift anywhere, also outside the ring: listen on the whole window
    const release = () => {
      const s = st.current
      if (s.id === -1) return
      if (performance.now() - s.last > 100) s.speed = DEG_PER_S // held still before letting go: no fling
      s.id = -1
    }
    const events = ['pointerup', 'pointercancel', 'blur'] as const
    events.forEach((e) => window.addEventListener(e, release))
    return () => {
      cancelAnimationFrame(raf)
      events.forEach((e) => window.removeEventListener(e, release))
    }
  }, [])

  const down = (e: PointerEvent) => {
    st.current = { ...st.current, id: e.pointerId, x: e.clientX, moved: false, last: performance.now() }
  }
  const move = (e: PointerEvent) => {
    const s = st.current
    if (e.pointerId !== s.id) return
    const dx = e.clientX - s.x
    if (!s.moved && Math.abs(dx) > 6) {
      s.moved = true
      stage.current?.setPointerCapture(e.pointerId) // only a real drag takes the pointer, so taps still reach the icons
    }
    if (!s.moved) return
    const now = performance.now()
    s.angle += dx * 0.45
    s.speed = Math.max(-600, Math.min(600, (-dx * 0.45 * 1000) / Math.max(1, now - s.last)))
    s.x = e.clientX
    s.last = now
  }
  const tap = (e: { preventDefault: () => void }) => {
    if (st.current.moved) e.preventDefault()
    st.current.moved = false
  }

  const size = sizes(screenW())
  const r0 = orbitRadius(screenW()) * size.wide
  return (
    <div
      ref={stage}
      data-fold="ring"
      className="orbit-stage orbit-live"
      style={{ height: Math.round(2 * r0 * 0.36 * size.tall + size.pad), ['--orbit-r' as string]: `${r0}px` }}
      onPointerDown={down}
      onPointerMove={move}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      role="navigation"
      aria-label="Parts of Haatmilao"
    >
      <div className="orbit-ring">
        <div className="orbit-track" style={{ height: `calc(var(--orbit-r) * ${0.72 * size.tall})` }} />
        <div className="orbit-logo glass" style={{ width: size.logo, height: size.logo, borderRadius: size.logo / 3 }}>
          <LogoAssemble size={size.mark} bare fromRest />
        </div>
        {PARTS.map((p, i) => {
          const Icon = p.icon
          const inner = (
            <>
              {p.glyph ? <AiGlyph size={18} /> : <Icon size={16} strokeWidth={1.7} />}
              <span className="absolute top-full mt-0.5 whitespace-nowrap text-[10px] font-medium text-ink-900">{p.label}</span>
            </>
          )
          const props = {
            ref: (el: HTMLElement | null) => {
              icons.current[i] = el
            },
            className: 'orbit-icon glass',
            style: { ...place(i, 0, r0, size.tall), width: size.icon, height: size.icon, borderRadius: 12, ['--i' as string]: i },
          }
          return 'to' in p ? (
            <Link key={p.label} to={p.to} onClick={tap} aria-label={p.label} {...props}>
              {inner}
            </Link>
          ) : (
            <button
              key={p.label}
              type="button"
              onClick={(e) => {
                tap(e)
                if (!e.defaultPrevented) p.onOpen()
              }}
              aria-label={p.label}
              {...props}
            >
              {inner}
            </button>
          )
        })}
      </div>
    </div>
  )
}
