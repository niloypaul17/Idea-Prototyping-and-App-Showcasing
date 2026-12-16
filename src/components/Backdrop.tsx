// Moving background behind the welcome and sign-in pages: Dhaka-commute objects (QR squares, map pins,
// rickshaw wheels, bus tickets, route dots, the logo) in three depth layers.
// - First load: the objects fly in.
// - Then they drift and bob slowly on their own, and tilting the phone (or moving the mouse) shifts them;
//   near layers move more than far ones, which gives depth.
// - iPhone only shares tilt after a tap and a yes, so we ask on the first tap that is not a button or link.
// - `live={false}` draws the same objects standing still (used behind the app's own screens).
// The loop writes transforms straight to the three layers, so React never re-renders.
import { useEffect, useRef } from 'react'
import { LOGO_PATHS, LOGO_VIEWBOX } from './Logo'
import './welcome.css'

type Kind = 'qr' | 'pin' | 'wheel' | 'ticket' | 'route' | 'link'
type Obj = { kind: Kind; x: number; y: number; size: number; rot: number; layer: 0 | 1 | 2 }

// x / y in % of the screen; layer 0 = far, 2 = near
const OBJECTS: Obj[] = [
  { kind: 'qr', x: 14, y: 12, size: 56, rot: -12, layer: 1 },
  { kind: 'pin', x: 86, y: 9, size: 40, rot: 8, layer: 2 },
  { kind: 'wheel', x: 92, y: 36, size: 84, rot: 0, layer: 0 },
  { kind: 'ticket', x: 6, y: 42, size: 70, rot: 18, layer: 2 },
  { kind: 'route', x: 50, y: 22, size: 130, rot: -6, layer: 0 },
  { kind: 'link', x: 78, y: 60, size: 52, rot: 14, layer: 1 },
  { kind: 'pin', x: 22, y: 70, size: 34, rot: -10, layer: 0 },
  { kind: 'qr', x: 90, y: 84, size: 46, rot: 20, layer: 2 },
  { kind: 'wheel', x: 10, y: 92, size: 64, rot: 0, layer: 1 },
  { kind: 'ticket', x: 58, y: 94, size: 60, rot: -14, layer: 0 },
  { kind: 'route', x: 36, y: 52, size: 110, rot: 160, layer: 1 },
  { kind: 'link', x: 30, y: 30, size: 30, rot: -20, layer: 0 },
  { kind: 'pin', x: 66, y: 44, size: 28, rot: 4, layer: 0 },
  { kind: 'qr', x: 48, y: 76, size: 34, rot: 8, layer: 1 },
]
// shooting stars: start x %, y %, seconds per round (the star shows for the first part of it), delay
const SHOOTING = [
  [55, 4, 5, 0.4],
  [88, 14, 7, 2.2],
  [30, 2, 9, 4.1],
  [96, 40, 8, 5.6],
  [70, 26, 11, 7.3],
]
const DEPTH = [0.35, 0.65, 1]
// the far layer is also a little blurred: welcome.css .bd-far (on each object, drawn once, not on the
// whole moving layer, which the browser would have to blur again every frame)
const LAYER_STYLE = [{ opacity: 0.55 }, { opacity: 0.8 }, { opacity: 1 }]
const SHIFT = 30 // px a near object moves at full tilt
const DRIFT = 22 // px of slow drift over time (halved if the computer asks for less motion)

const glassFill = 'var(--bd-fill)' // frosted fill; darker in dark mode (index.css)
const edge = 'color-mix(in srgb, var(--color-accent-strong) 35%, transparent)'

function Shape({ kind, size }: { kind: Kind; size: number }) {
  const common = { width: size, height: size, 'aria-hidden': true } as const
  switch (kind) {
    case 'qr':
      return (
        <svg viewBox="0 0 48 48" {...common}>
          <rect
            x="1"
            y="1"
            width="46"
            height="46"
            rx="11"
            style={{ fill: glassFill }}
            stroke={edge}
          />
          {[
            [9, 9],
            [27, 9],
            [9, 27],
          ].map(([x, y]) => (
            <rect
              key={`${x}${y}`}
              x={x}
              y={y}
              width="12"
              height="12"
              rx="3.5"
              fill="none"
              stroke="var(--color-accent)"
              strokeOpacity="0.5"
              strokeWidth="2.5"
            />
          ))}
          <rect
            x="29"
            y="29"
            width="8"
            height="8"
            rx="2"
            fill="var(--color-accent)"
            fillOpacity="0.45"
          />
        </svg>
      )
    case 'pin':
      return (
        <svg viewBox="0 0 40 48" {...common}>
          <path
            d="M20 46s16-14.5 16-26A16 16 0 0 0 4 20c0 11.5 16 26 16 26Z"
            style={{ fill: glassFill }}
            stroke={edge}
          />
          <circle cx="20" cy="20" r="6" fill="var(--color-accent)" fillOpacity="0.5" />
        </svg>
      )
    case 'wheel':
      return (
        <svg viewBox="0 0 80 80" {...common}>
          <circle
            cx="40"
            cy="40"
            r="37"
            style={{ fill: glassFill }}
            stroke="rgb(176 120 32 / 0.4)"
            strokeWidth="3"
          />
          <circle cx="40" cy="40" r="6" fill="rgb(176 120 32 / 0.45)" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4
            return (
              <line
                key={i}
                x1="40"
                y1="40"
                x2={40 + 33 * Math.cos(a)}
                y2={40 + 33 * Math.sin(a)}
                stroke="rgb(176 120 32 / 0.3)"
                strokeWidth="1.5"
              />
            )
          })}
        </svg>
      )
    case 'ticket':
      return (
        <svg viewBox="0 0 70 40" width={size} height={size * 0.57} aria-hidden>
          <path
            d="M6 2h58a4 4 0 0 1 4 4v9a5 5 0 0 0 0 10v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-9a5 5 0 0 0 0-10V6a4 4 0 0 1 4-4Z"
            style={{ fill: glassFill }}
            stroke="rgb(176 120 32 / 0.4)"
          />
          <line
            x1="48"
            y1="6"
            x2="48"
            y2="34"
            stroke="rgb(176 120 32 / 0.35)"
            strokeDasharray="3 3"
          />
          <rect x="10" y="12" width="28" height="4" rx="2" fill="rgb(176 120 32 / 0.3)" />
          <rect x="10" y="22" width="18" height="4" rx="2" fill="rgb(176 120 32 / 0.22)" />
        </svg>
      )
    case 'route':
      return (
        <svg viewBox="0 0 130 60" width={size} height={size * 0.46} aria-hidden>
          <path
            d="M6 52 C 40 50, 46 12, 80 14 S 118 8, 124 6"
            fill="none"
            stroke="var(--color-accent)"
            strokeOpacity="0.45"
            strokeWidth="2.5"
            strokeDasharray="5 6"
            strokeLinecap="round"
          />
          <circle cx="124" cy="6" r="4" fill="var(--color-accent)" fillOpacity="0.55" />
          <circle cx="6" cy="52" r="4" style={{ fill: glassFill }} stroke={edge} strokeWidth="2" />
        </svg>
      )
    case 'link':
      return (
        <svg viewBox={LOGO_VIEWBOX} {...common}>
          <g fill="var(--color-accent)" fillOpacity="0.32">
            {LOGO_PATHS.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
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
            // inside the app, calmer (owner, 6 Dec): the near layer and the big route lines are left out
            o.layer === layer && (live || (o.layer < 2 && o.kind !== 'route')) ? (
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
