// Moving background behind the app: shapes from rickshaw painting (marigolds, wheels, kites, peacock feathers), shaded so
// they look solid (owner, 23 Dec: colour and 3D shapes instead of a plain white page), in three depth layers.
// - First load: the objects fly in.
// - Then they drift and bob slowly on their own, and tilting the phone (or moving the mouse) shifts them;
//   near layers move more than far ones, which gives depth.
// - iPhone only shares tilt after a tap and a yes, so we ask on the first tap that is not a button or link.
// - `live={false}` draws the same objects standing still (used behind the app's own screens).
// The loop writes transforms straight to the three layers, so React never re-renders.
import { useEffect, useRef } from 'react'
import { petals } from './PetalBadge'
import './welcome.css'

type Kind = 'marigold' | 'wheel' | 'kite' | 'feather'
type Obj = { kind: Kind; x: number; y: number; size: number; rot: number; layer: 0 | 1 | 2 }

// x / y in % of the screen; layer 0 = far, 2 = near
const OBJECTS: Obj[] = [
  { kind: 'marigold', x: 6, y: 13, size: 96, rot: -12, layer: 1 },
  { kind: 'kite', x: 90, y: 14, size: 92, rot: 16, layer: 1 },
  { kind: 'wheel', x: 97, y: 47, size: 128, rot: 0, layer: 0 },
  { kind: 'feather', x: 4, y: 50, size: 120, rot: 24, layer: 1 },
  { kind: 'marigold', x: 70, y: 30, size: 40, rot: 10, layer: 0 },
  { kind: 'kite', x: 26, y: 33, size: 46, rot: -20, layer: 0 },
  { kind: 'marigold', x: 93, y: 80, size: 88, rot: 20, layer: 2 },
  { kind: 'wheel', x: 8, y: 92, size: 104, rot: 0, layer: 1 },
  { kind: 'feather', x: 64, y: 94, size: 92, rot: -58, layer: 0 },
]
// shooting stars: start x %, y %, seconds per round (the star shows for the first part of it), delay
const SHOOTING = [
  [55, 4, 11, 1],
  [88, 16, 17, 6],
  [34, 2, 23, 13],
]
const DEPTH = [0.35, 0.65, 1]
// the far layer is also a little blurred: welcome.css .bd-far (on each object, drawn once, not on the
// whole moving layer, which the browser would have to blur again every frame)
const LAYER_STYLE = [{ opacity: 0.55 }, { opacity: 0.8 }, { opacity: 1 }]
const SHIFT = 30 // px a near object moves at full tilt
const DRIFT = 22 // px of slow drift over time (halved if the computer asks for less motion)

const MARIGOLD = [petals(16, 38), petals(14, 29), petals(11, 20), petals(8, 11)]
const around = (n: number) => Array.from({ length: n }, (_, i) => (i / n) * 360)

// light falls from the top left on every shape
function Shades() {
  return (
    <svg width="0" height="0" className="absolute">
      <defs>
        <radialGradient id="bd-petal" cx="0.34" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffd766" />
          <stop offset="0.55" stopColor="#f5a01d" />
          <stop offset="1" stopColor="#c9600c" />
        </radialGradient>
        <linearGradient id="bd-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff8a68" />
          <stop offset="0.5" stopColor="#d63c28" />
          <stop offset="1" stopColor="#8e1f14" />
        </linearGradient>
        <linearGradient id="bd-metal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe39a" />
          <stop offset="1" stopColor="#c07a12" />
        </linearGradient>
        <linearGradient id="bd-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5fc37c" />
          <stop offset="1" stopColor="#1c6b3a" />
        </linearGradient>
        <radialGradient id="bd-eye" cx="0.38" cy="0.32" r="0.8">
          <stop offset="0" stopColor="#43c9bb" />
          <stop offset="1" stopColor="#07635d" />
        </radialGradient>
      </defs>
    </svg>
  )
}

function Shape({ kind, size }: { kind: Kind; size: number }) {
  const common = { width: size, height: size, 'aria-hidden': true } as const
  switch (kind) {
    case 'marigold':
      return (
        <svg viewBox="-48 -48 96 96" {...common}>
          {MARIGOLD.map((d, i) => (
            <path key={i} d={d} transform={`rotate(${i * 14})`} fill="url(#bd-petal)" stroke="#b9540a" strokeOpacity="0.35" />
          ))}
          <circle r="7" fill="#c9600c" />
          <circle cx="-2" cy="-2" r="3" fill="#ffc04a" />
        </svg>
      )
    case 'wheel':
      return (
        <svg viewBox="-50 -50 100 100" {...common}>
          {around(12).map((a) => (
            <line key={a} y1="-8" y2="-37" transform={`rotate(${a})`} stroke="url(#bd-metal)" strokeWidth="2.4" strokeLinecap="round" />
          ))}
          <circle r="42" fill="none" stroke="url(#bd-rim)" strokeWidth="9" />
          <circle r="36.5" fill="none" stroke="url(#bd-metal)" strokeWidth="2" />
          {around(12).map((a) => (
            <circle key={a} cy="-42" r="1.8" fill="#ffe39a" transform={`rotate(${a + 15})`} />
          ))}
          <circle r="10" fill="url(#bd-eye)" />
          <circle cx="-2.5" cy="-2.5" r="3.5" fill="#fff" fillOpacity="0.45" />
        </svg>
      )
    case 'kite':
      return (
        <svg viewBox="0 0 80 110" width={size} height={size * 1.375} aria-hidden>
          <path d="M40 74C52 84 28 92 42 106" fill="none" stroke="#d63c28" strokeWidth="2" strokeLinecap="round" />
          <path d="M34 88l10-5-1 9zM36 101l11-3-3 8z" fill="#f5a623" />
          {/* four faces, each catching the light its own way */}
          <path d="M40 3V34H6Z" fill="#f0634b" />
          <path d="M40 3V34H74Z" fill="#d63c28" />
          <path d="M6 34H40V75Z" fill="#1d9a8f" />
          <path d="M74 34H40V75Z" fill="#0a625c" />
          <circle cx="40" cy="34" r="9" fill="url(#bd-petal)" />
          <path d="M40 3V75M6 34H74" stroke="#fff3dc" strokeOpacity="0.7" strokeWidth="1.2" />
        </svg>
      )
    case 'feather':
      return (
        <svg viewBox="0 0 70 120" width={size * 0.58} height={size} aria-hidden>
          <path d="M35 60C36 84 33 102 26 118" fill="none" stroke="#1c6b3a" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M35 2C62 22 68 52 35 84C2 52 8 22 35 2Z" fill="url(#bd-leaf)" />
          <path d="M35 17C53 30 57 50 35 71C13 50 17 30 35 17Z" fill="url(#bd-petal)" />
          <path d="M35 28C48 37 50 50 35 63C20 50 22 37 35 28Z" fill="url(#bd-eye)" />
          <path d="M35 38C42 43 43 50 35 56C27 50 28 43 35 38Z" fill="#14275c" />
          <ellipse cx="29" cy="37" rx="4" ry="2.4" transform="rotate(-38 29 37)" fill="#fff" fillOpacity="0.5" />
        </svg>
      )
  }
}

export function Backdrop({ live = true }: { live?: boolean }) {
  const layerRefs = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    if (!live) return
    // Windows "Animation effects" off (or a phone's "reduce motion") still moves, just half as much
    const drift = matchMedia('(prefers-reduced-motion: reduce)').matches ? DRIFT / 2 : DRIFT
    let tx = 0 // where tilt/mouse wants us, -1..1
    let ty = 0
    let x = 0 // where we are now (eased toward tx/ty)
    let y = 0
    const clamp = (v: number) => Math.max(-1, Math.min(1, v))

    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return
      tx = clamp(e.gamma / 25) // left-right tilt
      ty = clamp((e.beta - 45) / 25) // forward-back, around a phone held at ~45°
    }
    const onMouse = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      tx = clamp((e.clientX / innerWidth) * 2 - 1)
      ty = clamp((e.clientY / innerHeight) * 2 - 1)
    }

    // iPhone: motion data needs permission, asked from a tap. Skip taps on buttons/links so a tap on
    // "Create account" just does that.
    const Orientation = window.DeviceOrientationEvent as unknown as
      { requestPermission?: () => Promise<'granted' | 'denied'> } | undefined
    const needsAsk = typeof Orientation?.requestPermission === 'function'
    const ask = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('a, button, input, label')) return
      window.removeEventListener('touchend', ask)
      Orientation!.requestPermission!()
        .then((r) => r === 'granted' && window.addEventListener('deviceorientation', onOrient))
        .catch(() => {}) // said no: the slow drift keeps going
    }
    if (needsAsk) window.addEventListener('touchend', ask)
    else window.addEventListener('deviceorientation', onOrient)
    window.addEventListener('pointermove', onMouse)

    let raf = 0
    let prev = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(now - prev, 50) / 16
      prev = now
      x += (tx - x) * 0.06 * dt
      y += (ty - y) * 0.06 * dt
      const t = now / 1000
      layerRefs.current.forEach((el, i) => {
        if (!el) return
        const dir = i === 1 ? -1 : 1 // middle layer drifts the other way, so layers slide past each other
        const dx = (x * SHIFT + Math.sin(t / 6.5 + i) * drift * dir) * DEPTH[i]
        const dy = (y * SHIFT + Math.cos(t / 8.3 + i) * drift * dir) * DEPTH[i]
        el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`
      })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('touchend', ask)
      window.removeEventListener('deviceorientation', onOrient)
      window.removeEventListener('pointermove', onMouse)
    }
  }, [live])

  return (
    <div className="backdrop" data-live={live} aria-hidden>
      <Shades />
      {/* dark mode only (welcome.css): a few shooting stars crossing the night sky */}
      {SHOOTING.map(([x, y, seconds, delay]) => (
        <i key={x} className="bd-shoot" style={{ left: `${x}%`, top: `${y}%`, animationDuration: `${seconds}s`, animationDelay: `${delay}s` }} />
      ))}
      {[0, 1, 2].map((layer) => (
        <div
          key={layer}
          ref={(el) => {
            layerRefs.current[layer] = el
          }}
          className={`backdrop-layer ${layer === 0 ? 'bd-far' : ''}`}
          style={
            live
              ? LAYER_STYLE[layer]
              : // inside the app: sharp (no blur), so it never looks foggy. How strong it is comes from
                // --bd-dim in index.css: full in light mode, fainter in dark mode
                { opacity: `calc(${LAYER_STYLE[layer].opacity} * var(--bd-dim, 0.6))` }
          }
        >
          {OBJECTS.map((o, i) =>
            // inside the app, calmer (owner, 6 Dec): the near layer is left out
            o.layer === layer && (live || o.layer < 2) ? (
              <div
                key={i}
                className="bd-obj"
                style={{
                  left: `${o.x}%`,
                  top: `${o.y}%`,
                  rotate: `${o.rot}deg`,
                  ['--d' as string]: `${i * 70}ms`,
                }}
              >
                <span
                  className="bd-float"
                  style={{
                    ['--fdur' as string]: `${6 + (i % 4) * 1.5}s`,
                    ['--fdel' as string]: `${-i * 0.9}s`,
                  }}
                >
                  <Shape kind={o.kind} size={o.size} />
                </span>
              </div>
            ) : null,
          )}
        </div>
      ))}
    </div>
  )
}
