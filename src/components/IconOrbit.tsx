// Sign-in / sign-up page: the welcome page's features as a turning ring of icons around the logo,
// seen a little from above (positions in src/lib/orbit.ts: front icons big and on top, back ones small
// and behind the logo).
// Coming from the welcome page, each feature card shrinks into its icon (a view transition: card and
// icon share the name vt-<key>). The icons start still and a little small, so the morph lands cleanly;
// then the ring grows and spins up, and keeps turning slowly. Drag it sideways to spin it.
import { memo, useEffect, useRef, type PointerEvent } from 'react'
import { FEATURES } from './featureCards'
import { LogoMark } from './Logo'
import { orbitSlot } from '../lib/orbit'
import './auth.css'

const MORPH_MS = 650 // how long the card -> icon morph takes (auth.css ::view-transition-group)
const BASE_DEG_PER_S = 14 // steady turn
const KICK_DEG_PER_S = 170 // the spin-up once the icons have landed

// ring radius from the window width (the same in render and in the loop, so React and the loop agree);
// phones fit the screen, tablets and laptops get a wider ring than the 480 px column
const radiusFor = (w: number) =>
  w >= 1024 ? 250 : w >= 768 ? 210 : Math.max(110, Math.min(170, (w - 32) / 2 - 30))

function place(i: number, angle: number, r: number) {
  const s = orbitSlot(i, FEATURES.length, angle, r)
  return {
    transform: `translate(-50%, -50%) translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) scale(${s.scale.toFixed(3)})`,
    zIndex: s.z,
    opacity: 0.5 + 0.5 * ((s.depth + 1) / 2),
  }
}

export const IconOrbit = memo(function IconOrbit({ morphing }: { morphing: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const iconRefs = useRef<(HTMLDivElement | null)[]>([])
  const r0 = radiusFor(typeof window === 'undefined' ? 390 : window.innerWidth)
  const drag = useRef({ id: -1, lastX: 0, lastT: 0, v: 0 })
  const st = useRef({ angle: 0, speed: 0, base: 0, dragging: false })

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const s = st.current
    // wait for the morph to land, then grow and spin up (no morph: start right away)
    const startIn = morphing ? MORPH_MS : 80
    const start = window.setTimeout(() => {
      stage.classList.add('orbit-live')
      if (still) return
      s.base = BASE_DEG_PER_S
      s.speed = KICK_DEG_PER_S
    }, startIn)

    let raf = 0
    let prev = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(now - prev, 50) / 1000
      prev = now
      if (!s.dragging) {
        s.angle -= s.speed * dt
        s.speed += (s.base - s.speed) * (1 - Math.pow(0.12, dt)) // eases back to the steady turn
      }
      const r = radiusFor(window.innerWidth)
      stage.style.setProperty('--orbit-r', `${r}px`)
      iconRefs.current.forEach((el, i) => {
        if (!el) return
        const p = place(i, s.angle, r)
        el.style.transform = p.transform
        el.style.zIndex = String(p.zIndex)
        el.style.opacity = String(p.opacity)
      })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      window.clearTimeout(start)
      cancelAnimationFrame(raf)
    }
  }, [morphing])

  // drag sideways to spin; let go and it coasts back to its steady turn
  function down(e: PointerEvent) {
    drag.current = { id: e.pointerId, lastX: e.clientX, lastT: performance.now(), v: 0 }
    st.current.dragging = true
    stageRef.current?.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    const d = drag.current
    if (e.pointerId !== d.id) return
    const now = performance.now()
    const deg = (e.clientX - d.lastX) * 0.45
    st.current.angle += deg
    d.v = (deg / Math.max(1, now - d.lastT)) * 1000 // deg per second
    d.lastX = e.clientX
    d.lastT = now
  }
  function up(e: PointerEvent) {
    const d = drag.current
    if (e.pointerId !== d.id) return
    d.id = -1
    st.current.dragging = false
    // the ring turns with negative angles, so a drag's speed goes in with its sign flipped
    st.current.speed = Math.max(-600, Math.min(600, -d.v))
  }

  return (
    <div
      ref={stageRef}
      className={`orbit-stage ${morphing ? 'orbit-morph' : ''}`}
      style={{ ['--orbit-r' as string]: `${r0}px` }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      aria-hidden
    >
      <div className="orbit-ring">
        <div className="orbit-track" />
        {/* the logo in the middle: the welcome page's logo morphs into it */}
        <div className="orbit-logo glass" style={{ viewTransitionName: 'vt-logo' }}>
          <LogoMark size={46} className="text-accent" />
        </div>
        {FEATURES.map((f, i) => {
          const Icon = f.icon
          return (
            <div
              key={f.key}
              ref={(el) => {
                iconRefs.current[i] = el
              }}
              className="orbit-icon glass"
              style={{
                ...place(i, 0, r0),
                viewTransitionName: `vt-${f.key}`,
                ['--i' as string]: i,
              }}
            >
              <Icon size={22} strokeWidth={1.7} />
            </div>
          )
        })}
      </div>
    </div>
  )
})
