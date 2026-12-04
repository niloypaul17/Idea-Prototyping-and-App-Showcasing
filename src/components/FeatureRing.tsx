// Welcome page feature ring: the app's features as cards in an endless, slowly turning cover-flow.
// - Five cards show: the centre one big, two on each side smaller and turned inward (maths in src/lib/ring.ts).
// - It turns on its own at a slow, steady speed. Swipe to spin it (with momentum); tap a side card to
//   bring it forward; arrow keys, the arrow buttons and a pause button work too.
// - Every card's small scene animates on a loop (CSS in welcome.css).
// The motion runs in one requestAnimationFrame loop that writes styles straight to the cards,
// so React only re-renders when the centre card changes.
// Kept light so it stays smooth on cheap phones (measured, 4 Dec): the side-card veil's strength is written
// to the veil itself (a CSS variable on the card made the browser restyle the whole card every frame),
// and only the front card and its two neighbours play their scene loops (data-near); the rest pause.
// Also used on the Home dashboard with its own cards: `items` picks the cards and `links` makes
// each one open its part of the app (tap the front card, or its "Open" button); there it is also
// `compact` (a little smaller).
// Welcome page only: `mirror` draws a copy that has no motion of its own; the real ring writes the same
// transforms to it every frame, so the theme lens (ThemeLens.tsx) shows exactly the same ring.
// `tiles` (welcome page only) adds an icon tile for every card. When `leaving` turns on (Sign in /
// Sign up tapped), the ring spins faster while each card shrinks and fades into its icon tile, and the
// tiles spread onto the same flat ring the sign-in page shows (src/lib/orbit.ts). Then `onLeft(angle)`
// is called and the page changes; the tiles carry view-transition names, so they glide onto the
// sign-in ring (IconOrbit.tsx), which starts at that same angle.
// `arriveAngle` (back from the sign-in page) plays the same thing backwards: the ring starts folded at the
// sign-in ring's angle (so the icons glide onto the tiles), waits for the glide, then the tiles unfold
// into cards while the spin slows to the normal turn.
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { cardOffset, nearestIndex, releaseVelocity, slotLook, snapTarget } from '../lib/ring'
import { ORBIT_START_SCALE, orbitRadius, orbitSlot } from '../lib/orbit'
import { FEATURES, type Feature } from './featureCards'
import './welcome.css'

export type RingLinks = Record<string, { to: string; cta: string }>
const DEG_PER_PX = 0.22 // how far the ring turns per pixel of swipe
const IDLE_MS = 1800 // wait this long after a touch before turning on its own again
const AUTO_DEG_PER_S = 7 // steady self-turn speed: about 6 seconds per card
const FOLD_MS = 700 // cards -> icon tiles before the page changes
const FOLD_SPIN_DEG_PER_S = 110 // extra spin at the end of the fold
export const ARRIVE_HOLD_MS = 540 // coming back: stay folded while the icons glide in (auth.css 0.52 s)
const TILE_PX = 56 // icon tile size (same as the sign-in ring's icons, auth.css .orbit-icon)
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
// drawn width of a card (welcome.css: 248 px, zoomed per screen size)
const cardWidth = () => 248 * (innerWidth >= 1024 ? 1.05 : innerWidth >= 768 ? 0.84 : 0.76)

// The copy (mirror) of the welcome ring: its cards and setters, filled in by the copy, used by the real ring.
type Mirror = {
  cards: (HTMLDivElement | null)[]
  setActive: (n: number) => void
  setPaused: (p: boolean) => void
}
let mirror: Mirror | null = null

// each card's veil element (looked up once) and the last strength written to it
const veils = new WeakMap<HTMLElement, { el: HTMLElement | null; dim: number }>()
function setVeil(card: HTMLElement, dim: number) {
  let v = veils.get(card)
  if (!v) {
    v = { el: card.querySelector<HTMLElement>('.ring-veil'), dim: -1 }
    veils.set(card, v)
  }
  if (!v.el || Math.abs(v.dim - dim) < 0.01) return // unchanged: write nothing
  v.dim = dim
  v.el.style.opacity = dim.toFixed(2)
}

export function FeatureRing({
  items = FEATURES,
  links,
  label = 'What Haatmilao does',
  compact = false,
  isMirror = false,
  tiles = false,
  leaving = false,
  onLeft,
  arriveAngle,
}: {
  items?: Feature[]
  links?: RingLinks
  label?: string
  compact?: boolean // smaller cards and stage (Home)
  isMirror?: boolean // the lens copy: no motion of its own
  tiles?: boolean // icon tiles for folding into the sign-in ring (welcome page only)
  leaving?: boolean // fold the cards into icon tiles
  onLeft?: (angle: number) => void // the fold is done; angle = where the ring stopped
  arriveAngle?: number // back from the sign-in page: start folded at this angle, then unfold
}) {
  const COUNT = items.length
  const STEP = 360 / COUNT
  const navigate = useNavigate()
  const stageRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])
  const tileRefs = useRef<(HTMLDivElement | null)[]>([])
  const onLeftRef = useRef(onLeft)
  useEffect(() => {
    onLeftRef.current = onLeft
  }, [onLeft])
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  // Motion state lives in a ref so the loop can change it every frame without re-rendering.
  const m = useRef({
    angle: arriveAngle ?? 0,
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
    paused: false, // the pause button
    active: 0,
    foldStart: 0, // when the fold into icon tiles began (0 = not folding)
    folded: false,
    // coming back: when the unfold starts (0 = not arriving); set when the loop starts
    unfoldStart: arriveAngle === undefined ? 0 : -1,
  })

  // Sign in / Sign up tapped: start folding (the loop below does the motion)
  useEffect(() => {
    const s = m.current
    if (leaving && !s.foldStart) {
      s.foldStart = performance.now()
      s.dragging = false
      s.velocity = 0
      s.target = null
    }
  }, [leaving])

  // the copy registers itself so the real ring can drive it
  useEffect(() => {
    if (!isMirror) return
    mirror = { cards: cardRefs.current, setActive, setPaused }
    return () => {
      mirror = null
    }
  }, [isMirror])

  useEffect(() => {
    if (isMirror) return // the real ring moves the copy
    const s = m.current
    s.lastInput = performance.now()
    if (s.unfoldStart === -1) s.unfoldStart = performance.now() + ARRIVE_HOLD_MS
    let raf = 0
    let prev = performance.now()

    function frame(now: number) {
      const dt = Math.min(now - prev, 50) / 16 // in 16 ms steps; capped so a paused tab does not jump
      prev = now
      // fold progress 0..1 (eased); while folding the ring spins up and ignores touches
      let fold = s.foldStart ? easeInOut(Math.min(1, (now - s.foldStart) / FOLD_MS)) : 0
      // coming back: folded and still during the glide, then unfolding (the fold backwards)
      let unfolding = false
      if (s.unfoldStart > 0 && !s.foldStart) {
        unfolding = true
        fold = 1 - easeInOut(Math.max(0, Math.min(1, (now - s.unfoldStart) / FOLD_MS)))
        if (fold <= 0) {
          s.unfoldStart = 0
          unfolding = false
          s.lastInput = now - IDLE_MS // carry on turning at once, no pause
          tileRefs.current.forEach((t) => t && (t.style.visibility = 'hidden'))
        }
      }
      if (s.foldStart) {
        s.angle -= ((AUTO_DEG_PER_S + FOLD_SPIN_DEG_PER_S * fold) * dt * 16) / 1000
      } else if (unfolding) {
        // the spin winds down as the cards open (none while still gliding in)
        if (now >= s.unfoldStart) s.angle -= ((AUTO_DEG_PER_S + FOLD_SPIN_DEG_PER_S * fold) * dt * 16) / 1000
      } else if (!s.dragging) {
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
        } else if (now - s.lastInput > IDLE_MS && !s.hold && !s.paused) {
          // turn on its own, slowly and steadily
          s.angle -= (AUTO_DEG_PER_S * dt * 16) / 1000
        }
      }

      const width = stageRef.current?.clientWidth ?? 360
      const r = orbitRadius(innerWidth)
      const k = ORBIT_START_SCALE // the sign-in ring starts this small (auth.css .orbit-ring)
      cardRefs.current.forEach((el, i) => {
        if (!el) return
        const slot = cardOffset(s.angle, i, COUNT) / STEP // card-steps from the centre
        const look = slotLook(slot, width)
        let transform = `translate(-50%, -50%) translate3d(${look.x}px, 0, ${look.z}px) rotateY(${look.rotate}deg) scale(${look.scale.toFixed(3)})`
        let opacity = look.opacity
        let z = 100 - Math.round(Math.abs(slot) * 10)
        const tile = tileRefs.current[i]
        if (fold > 0 && tile) {
          // from its cover-flow place to its place on the flat icon ring, shrinking to tile size
          const o = orbitSlot(i, COUNT, s.angle, r)
          const x = lerp(look.x, o.x * k, fold)
          const y = o.y * k * fold
          const tileScale = o.scale * k
          const cardScale = lerp(look.scale, (TILE_PX * tileScale) / cardWidth(), fold)
          transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${lerp(look.z, 0, fold).toFixed(1)}px) rotateY(${lerp(look.rotate, 0, fold).toFixed(1)}deg) scale(${cardScale.toFixed(3)})`
          opacity = look.opacity * Math.max(0, 1 - fold / 0.7) // the card fades as its tile appears
          if (fold > 0.5) z = o.z
          const tileIn = Math.min(1, Math.max(0, (fold - 0.2) / 0.6))
          tile.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${(tileScale * lerp(0.55, 1, tileIn)).toFixed(3)})`
          tile.style.opacity = String((o.opacity * tileIn).toFixed(3))
          tile.style.zIndex = String(o.z + 1)
          tile.style.visibility = 'visible'
        }
        // the same look on this card and on its copy in the lens (if there is one)
        for (const c of [el, mirror?.cards[i]]) {
          if (!c) continue
          c.style.transform = transform
          c.style.opacity = String(opacity)
          setVeil(c, look.dim)
          c.style.zIndex = String(z)
          // '' (not 'visible'): the lens copy's cards must stay hidden while the lens is closed
          c.style.visibility = opacity === 0 ? 'hidden' : ''
        }
      })
      // only a fold started by Sign in / Sign up counts (coming back the ring also starts folded,
      // and counting that would use up this call, so a second trip would never change page)
      if (s.foldStart && fold >= 1 && !s.folded) {
        s.folded = true
        onLeftRef.current?.(s.angle)
      }

      const n = nearestIndex(s.angle, COUNT)
      if (n !== s.active) {
        s.active = n
        setActive(n)
        mirror?.setActive(n)
      }
      raf = requestAnimationFrame(frame)
    }
    // place the cards right away (not one frame later), so a view transition back from the sign-in
    // page sees them where they belong
    frame(prev)
    return () => cancelAnimationFrame(raf)
  }, [COUNT, STEP, isMirror])

  // Bring card i to the front (shortest way round).
  const goTo = useCallback(
    (i: number) => {
      const s = m.current
      s.velocity = 0
      s.target = s.angle - cardOffset(s.angle, i, COUNT)
      s.lastInput = performance.now()
    },
    [COUNT],
  )
  const step = (dir: 1 | -1) => {
    const s = m.current
    goTo((nearestIndex(s.target ?? s.angle, COUNT) + dir + COUNT) % COUNT)
  }

  function onPointerDown(e: PointerEvent) {
    const s = m.current
    if (s.foldStart || s.unfoldStart) return // no swiping while it folds or unfolds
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
        className={`ring-stage ${compact ? 'ring-compact' : ''}`}
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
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
        {items.map((f, i) => {
          const Icon = f.icon
          const Scene = f.scene
          const link = links?.[f.key]
          return (
            <div
              key={f.key}
              ref={(el) => {
                cardRefs.current[i] = el
              }}
              className="ring-card"
              data-active={i === active}
              data-near={Math.min((i - active + COUNT) % COUNT, (active - i + COUNT) % COUNT) <= 1}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${COUNT}: ${f.title}`}
              onClick={() => {
                if (m.current.moved) return
                if (i !== m.current.active) goTo(i)
                else if (link) navigate(link.to) // the front card opens its screen
              }}
            >
              {/* ring-face carries the look; it is zoomed down on small screens (welcome.css) */}
              <div className="ring-face">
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
                {link && (
                  <span className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-[13px] font-medium text-white">
                    {link.cta} <ArrowRight size={14} strokeWidth={2} />
                  </span>
                )}
                {/* soft veil over side cards; its strength is written by the loop (setVeil) */}
                <div className="ring-veil" aria-hidden />
              </div>
            </div>
          )
        })}
        {/* the icon tiles the cards fold into (hidden until Sign in / Sign up is tapped) */}
        {tiles &&
          items.map((f, i) => {
            const Icon = f.icon
            return (
              <div
                key={f.key}
                ref={(el) => {
                  tileRefs.current[i] = el
                }}
                className="ring-tile glass"
                style={{ viewTransitionName: `vt-${f.key}` }}
                aria-hidden
              >
                <Icon size={22} strokeWidth={1.7} />
              </div>
            )
          })}
      </div>

      <div className="leave-fade mt-1 flex items-center justify-center gap-3">
        <button
          type="button"
          className="btn-glass size-10 rounded-full p-0"
          aria-label="Previous feature"
          onClick={() => step(-1)}
        >
          <ChevronLeft size={18} strokeWidth={1.5} />
        </button>
        <div className="flex gap-1.5" aria-hidden>
          {items.map((f, i) => (
            <span
              key={f.key}
              className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${i === active ? 'w-4 bg-ink-900' : 'w-1.5 bg-ink-300/70'}`}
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
        <button
          type="button"
          className="btn-glass size-10 rounded-full p-0"
          aria-label={paused ? 'Play' : 'Pause'}
          aria-pressed={paused}
          onClick={() => {
            m.current.paused = !paused
            setPaused(!paused)
            mirror?.setPaused(!paused)
          }}
        >
          {paused ? <Play size={16} strokeWidth={1.75} /> : <Pause size={16} strokeWidth={1.75} />}
        </button>
      </div>
    </div>
  )
}
