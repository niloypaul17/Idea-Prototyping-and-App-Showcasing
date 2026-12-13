// Home: the parts of the community as a slowly turning ring of icons around the logo, the same ring as
// the sign-in page (positions from src/lib/orbit.ts, look from auth.css). Every part is equal: tap an
// icon to open it; drag sideways to spin the ring (a drag never counts as a tap).
import { useEffect, useRef, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { BriefcaseBusiness, Dices, Gamepad2, HeartHandshake, History, Mountain, Route, ScanLine, Settings, Timer, User, Users, Wallet } from 'lucide-react'
import { AiGlyph } from './NowGlyphs'
import { LogoAssemble } from './LogoAssemble'
import { openAssistant } from './Assistant'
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
  { label: 'History', icon: History, to: '/history' },
  { label: 'Scan', icon: ScanLine, to: '/scan' },
  { label: 'My way', icon: Route, to: '/route' },
  { label: 'Spare', icon: Timer, to: '/spare' },
  { label: 'Active', icon: Users, to: '/active' },
  { label: 'Profile', icon: User, to: '/me' },
  { label: 'Settings', icon: Settings, to: '/settings' },
]
const DEG_PER_S = 10 // steady turn

function place(i: number, angle: number, r: number) {
  const s = orbitSlot(i, PARTS.length, angle, r)
  return {
    transform: `translate(-50%, -50%) translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) scale(${s.scale.toFixed(3)})`,
    zIndex: s.z,
    opacity: s.opacity,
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
      if (s.id === -1) {
        s.angle -= s.speed * dt
        s.speed += (DEG_PER_S - s.speed) * (1 - Math.pow(0.15, dt)) // coasts back to the steady turn
      }
      const r = orbitRadius(window.innerWidth) * 0.86
      stage.current?.style.setProperty('--orbit-r', `${r}px`)
      icons.current.forEach((el, i) => {
        if (!el) return
        const p = place(i, s.angle, r)
        el.style.transform = p.transform
        el.style.zIndex = String(p.zIndex)
        el.style.opacity = String(p.opacity)
      })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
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
  const up = (e: PointerEvent) => {
    if (e.pointerId === st.current.id) st.current.id = -1
  }
  const tap = (e: { preventDefault: () => void }) => {
    if (st.current.moved) e.preventDefault()
    st.current.moved = false
  }

  const r0 = orbitRadius(typeof window === 'undefined' ? 390 : window.innerWidth) * 0.86
  return (
    <div
      ref={stage}
      className="orbit-stage orbit-live"
      style={{ height: 'clamp(168px, 42vw, 210px)', ['--orbit-r' as string]: `${r0}px` }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      role="navigation"
      aria-label="Parts of Haatmilao"
    >
      <div className="orbit-ring">
        <div className="orbit-track" />
        <div className="orbit-logo glass" style={{ width: 62, height: 62, borderRadius: 20 }}>
          <LogoAssemble size={32} bare fromRest />
        </div>
        {PARTS.map((p, i) => {
          const Icon = p.icon
          const inner = (
            <>
              {p.glyph ? <AiGlyph size={20} /> : <Icon size={18} strokeWidth={1.7} />}
              <span className="absolute top-full mt-0.5 whitespace-nowrap text-[10px] font-medium text-ink-900">{p.label}</span>
            </>
          )
          const props = {
            ref: (el: HTMLElement | null) => {
              icons.current[i] = el
            },
            className: 'orbit-icon glass',
            style: { ...place(i, 0, r0), width: 40, height: 40, borderRadius: 14, ['--i' as string]: i },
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
