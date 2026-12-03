// Welcome page feature ring: the app's features as cards on a slowly turning 3D ring.
// - The front card is big; cards further round are smaller and fainter (maths in src/lib/ring.ts).
// - It turns on its own, slowing down as each card reaches the front. Swipe to spin it (with momentum);
//   tap a side card to bring it forward; arrow keys and the two buttons work too.
// - A card's small animation plays every time it reaches the front.
// The motion runs in one requestAnimationFrame loop that writes styles straight to the cards,
// so React only re-renders when the front card changes.
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cardLook, cardOffset, nearestIndex, releaseVelocity, snapTarget } from '../lib/ring'
import { FEATURES } from './featureCards'
import './welcome.css'

const COUNT = FEATURES.length
const STEP = 360 / COUNT
const DEG_PER_PX = 0.22 // how far the ring turns per pixel of swipe
const IDLE_MS = 2600 // wait this long after a touch before turning on its own
const FRONT_DEG = 9 // a card counts as "at the front" within this many degrees

export function FeatureRing() {
  const stageRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])
  const [active, setActive] = useState(0)
  // Motion state lives in a ref so the loop can change it every frame without re-rendering.
  const m = useRef({
    angle: 0,
    velocity: 0, // degrees per 16 ms
    target: null as number | null, // angle we are easing to
    pointerId: -1,
    dragging: false,
    moved: false,
    startX: 0,
    startAngle: 0,
    lastX: 0,
    lastT: 0,
    lastInput: 0,
    hold: false, // mouse over the ring or keyboard focus in it: stop turning on its own
    active: 0,
  })

  useEffect(() => {
    const s = m.current
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    s.lastInput = performance.now()
    let raf = 0
    let prev = performance.now()

    function frame(now: number) {
      const dt = Math.min(now - prev, 50) / 16 // in 16 ms steps; capped so a paused tab does not jump
      prev = now
      if (!s.dragging) {
        if (Math.abs(s.velocity) > 0.03) {
          // momentum after a swipe, slowing down by friction
          s.angle += s.velocity * dt
          s.velocity *= Math.pow(0.93, dt)
          if (Math.abs(s.velocity) <= 0.03) s.target = snapTarget(s.angle, COUNT)
        } else if (s.target !== null) {
          // ease to the chosen card
          const gap = s.target - s.angle
          s.angle += gap * (1 - Math.pow(0.88, dt))
          if (Math.abs(gap) < 0.05) {
            s.angle = s.target
            s.target = null
          }
        } else if (now - s.lastInput > IDLE_MS && !s.hold && !reduce.matches) {
          // turn on its own: slow near a centred card, quicker between cards
          const off =
            Math.abs(cardOffset(s.angle, nearestIndex(s.angle, COUNT), COUNT)) / (STEP / 2)
          s.angle -= ((1.6 + 11 * off) * (dt * 16)) / 1000
        }
      }

      const width = stageRef.current?.clientWidth ?? 360
      const radius = width < 600 ? 250 : width < 900 ? 330 : 380
      cardRefs.current.forEach((el, i) => {
        if (!el) return
        const off = cardOffset(s.angle, i, COUNT)
        const look = cardLook(off)
        el.style.transform = `translate(-50%, -50%) translateZ(${-radius}px) rotateY(${off}deg) translateZ(${radius}px) scale(${look.scale})`
        el.style.opacity = String(look.opacity)
        el.style.zIndex = String(200 - Math.round(Math.abs(off)))
        el.style.visibility = look.opacity === 0 ? 'hidden' : 'visible'
      })

      const n = nearestIndex(s.angle, COUNT)
      const front = Math.abs(cardOffset(s.angle, n, COUNT)) < FRONT_DEG ? n : -1
      if (front !== s.active) {
        s.active = front
        setActive(front)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  // Bring card i to the front (shortest way round).
  const goTo = useCallback((i: number) => {
    const s = m.current
    s.velocity = 0
    s.target = s.angle - cardOffset(s.angle, i, COUNT)
    s.lastInput = performance.now()
  }, [])
  const step = (dir: 1 | -1) => {
    const s = m.current
    goTo((nearestIndex(s.target ?? s.angle, COUNT) + dir + COUNT) % COUNT)
  }

  function onPointerDown(e: PointerEvent) {
    const s = m.current
    s.pointerId = e.pointerId
    s.startX = s.lastX = e.clientX
    s.lastT = performance.now()
    s.startAngle = s.angle
    s.moved = false
    s.velocity = 0
    s.target = null
    s.lastInput = performance.now()
  }
  function onPointerMove(e: PointerEvent) {
    const s = m.current
    if (e.pointerId !== s.pointerId) return
    const dx = e.clientX - s.startX
    // only a real sideways move counts as a swipe, so taps stay taps
    if (!s.moved && Math.abs(dx) > 6) {
      s.moved = true
      s.dragging = true
      stageRef.current?.setPointerCapture(e.pointerId)
    }
    if (!s.dragging) return
    const now = performance.now()
    s.angle = s.startAngle + dx * DEG_PER_PX
    const v = ((e.clientX - s.lastX) * DEG_PER_PX * 16) / Math.max(1, now - s.lastT)
    s.velocity = Math.max(-12, Math.min(12, v)) // cap very fast flicks
    s.lastX = e.clientX
    s.lastT = now
    s.lastInput = now
  }
  function onPointerUp(e: PointerEvent) {
    const s = m.current
    if (e.pointerId !== s.pointerId) return
    s.pointerId = -1
    s.lastInput = performance.now()
    if (s.dragging) {
      s.dragging = false
      s.velocity = releaseVelocity(s.velocity, performance.now() - s.lastT)
      if (Math.abs(s.velocity) <= 0.03) s.target = snapTarget(s.angle, COUNT)
    } else if (s.target === null && Math.abs(s.velocity) <= 0.03) {
      s.target = snapTarget(s.angle, COUNT)
    }
  }

  return (
    <div className="relative">
      <div
        ref={stageRef}
        className="ring-stage"
        role="region"
        aria-roledescription="carousel"
        aria-label="What Haatmilao does"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') m.current.hold = true
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') m.current.hold = false
        }}
        onFocus={(e) => {
          // only keyboard focus pauses the ring; a tap also focuses it, and must not stop it for good
          if (e.currentTarget.matches(':focus-visible')) m.current.hold = true
        }}
        onBlur={() => (m.current.hold = false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') step(-1)
          if (e.key === 'ArrowRight') step(1)
        }}
      >
        {FEATURES.map((f, i) => {
          const Icon = f.icon
          const Scene = f.scene
          return (
            <div
              key={f.key}
              ref={(el) => {
                cardRefs.current[i] = el
              }}
              className="ring-card"
              data-active={i === active}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${COUNT}: ${f.title}`}
              onClick={() => {
                if (!m.current.moved && i !== m.current.active) goTo(i)
              }}
            >
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-accent-tint text-accent-strong">
                  <Icon size={16} strokeWidth={1.75} />
                </span>
                <span className="text-[12px] font-medium text-ink-700">{f.label}</span>
                {f.soon && (
                  <span className="ml-auto rounded-full bg-ink-100 px-2 py-0.5 text-[11px] text-ink-500">
                    Coming soon
                  </span>
                )}
              </div>
              <p className="mt-2.5 text-[17px] font-semibold leading-6 tracking-tight text-ink-950">
                {f.title}
              </p>
              <div className="ring-scene mt-2.5">
                <Scene />
              </div>
              <p className="mt-2.5 text-[13px] leading-[18px] text-ink-500">{f.line}</p>
            </div>
          )
        })}
      </div>

      <div className="mt-1 flex items-center justify-center gap-3">
        <button
          type="button"
          className="btn-glass size-10 rounded-full p-0"
          aria-label="Previous feature"
          onClick={() => step(-1)}
        >
          <ChevronLeft size={18} strokeWidth={1.5} />
        </button>
        <div className="flex gap-1.5" aria-hidden>
          {FEATURES.map((f, i) => (
            <span
              key={f.key}
              className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${i === active ? 'w-4 bg-accent' : 'w-1.5 bg-ink-300/70'}`}
            />
          ))}
        </div>
        <button
          type="button"
          className="btn-glass size-10 rounded-full p-0"
          aria-label="Next feature"
          onClick={() => step(1)}
        >
          <ChevronRight size={18} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  )
}
