// Small animated "scenes" inside the welcome page's feature cards (data in featureCards.tsx).
// Each scene shows its finished state; the fx-* classes (welcome.css) play the animation
// only while its card is at the front of the ring.
import type { CSSProperties } from 'react'
import { BadgeCheck, Droplet, Package } from 'lucide-react'

// delay helper: style={d(400)} sets the CSS variable the fx classes read
const d = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

// Scene size matches the card's inner width so SVG and HTML share one coordinate box.
const W = 216
const H = 132

export function RouteScene() {
  const route = 'M18 112 C 60 108, 78 52, 118 56 S 176 34, 198 22'
  return (
    <div className="w-full relative" style={{ width: W, height: H }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="absolute inset-0" aria-hidden>
        {/* faint street grid */}
        <g stroke="var(--color-ink-900)" strokeOpacity="0.07" strokeWidth="1">
          {[26, 58, 90, 122].map((y) => (
            <line key={y} x1="0" x2={W} y1={y} y2={y - 14} />
          ))}
          {[40, 100, 160].map((x) => (
            <line key={x} x1={x} x2={x + 18} y1="0" y2={H} />
          ))}
        </g>
        <mask id="route-reveal">
          <path
            d={route}
            pathLength={1}
            className="fx-draw"
            stroke="white"
            strokeWidth="8"
            fill="none"
          />
        </mask>
        <path
          d={route}
          stroke="var(--color-accent)"
          strokeWidth="2.5"
          strokeDasharray="5 5"
          strokeLinecap="round"
          fill="none"
          mask="url(#route-reveal)"
        />
        {/* the request: AIUB library */}
        <circle cx="118" cy="56" r="7" fill="var(--color-accent)" fillOpacity="0.15" />
        <circle cx="118" cy="56" r="3.5" fill="var(--color-accent)" />
      </svg>
      {/* Rafi walking along the route */}
      <span
        className="fx-walk absolute left-0 top-0 size-3 rounded-full border-2 border-surface bg-ink-900 shadow"
        style={{ offsetPath: `path("${route}")` }}
      />
      <span
        className="fx-pop absolute right-1 bottom-2 rounded-full bg-surface px-2 py-1 font-mono text-[11px] text-accent-strong shadow-sm"
        style={d(1300)}
      >
        8 min · on your way
      </span>
    </div>
  )
}

export function WriterScene() {
  return (
    <div className="w-full flex h-full flex-col justify-center gap-2 px-3" style={{ height: H }}>
      <p className="fx-type self-start rounded-2xl rounded-bl-md bg-surface px-3 py-2 text-[12px] leading-4 text-ink-900 shadow-sm">
        amar recursion e help lagbe, library te 15 min
      </p>
      <div className="flex flex-wrap gap-1.5">
        {['Study help', '15 min', '1 credit', 'AIUB library'].map((t, i) => (
          <span
            key={t}
            className="fx-pop rounded-full bg-accent-tint px-2 py-1 text-[11px] font-medium text-accent-strong"
            style={d(1500 + i * 140)}
          >
            {t}
          </span>
        ))}
      </div>
    </div>
  )
}

// A fixed, made-up pattern that looks like a QR code (decoration only).
const QR_BITS = '1110111 1000101 1011101 0010100 1101011 0100110 1011101'.split(' ')
export function QrScene() {
  return (
    <div className="w-full flex items-center justify-center gap-4" style={{ height: H }}>
      <div className="relative size-[92px] overflow-hidden rounded-xl bg-surface p-2 shadow-sm">
        <svg viewBox="0 0 7 7" className="size-full" aria-hidden>
          {QR_BITS.flatMap((row, y) =>
            [...row].map((b, x) =>
              b === '1' ? (
                <rect
                  key={`${x}-${y}`}
                  x={x}
                  y={y}
                  width="1"
                  height="1"
                  rx="0.2"
                  fill="var(--color-ink-900)"
                />
              ) : null,
            ),
          )}
        </svg>
        <span className="fx-scan absolute inset-x-1 top-1 h-0.5 rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)]" />
      </div>
      <div className="fx-pop flex flex-col items-start gap-1" style={d(1400)}>
        <span className="flex size-8 items-center justify-center rounded-full bg-accent text-white">
          <BadgeCheck size={18} strokeWidth={1.75} />
        </span>
        <span className="text-[12px] font-medium text-ink-900">Handshake done</span>
        <span className="font-mono text-[11px] text-ink-500">1 credit moved</span>
      </div>
    </div>
  )
}

export function CreditsScene() {
  return (
    <div className="w-full flex flex-col justify-center px-4" style={{ height: H }}>
      <p className="text-[11px] text-ink-500">Your balance</p>
      <div className="flex items-baseline gap-1.5">
        <span className="relative inline-block h-[40px] overflow-hidden font-mono text-[34px] font-medium leading-[40px] tabular-nums text-ink-950">
          <span className="fx-roll block">
            <span className="block">5</span>
            <span className="block">4</span>
          </span>
        </span>
        <span className="text-[13px] text-ink-500">credits</span>
      </div>
      <p
        className="fx-rise mt-2 flex items-center justify-between rounded-xl bg-surface px-3 py-2 text-[12px] shadow-sm"
        style={d(1000)}
      >
        <span className="text-ink-700">Walked Mitu to Kuratoli</span>
        <span className="font-mono font-medium text-accent-strong">+1</span>
      </p>
    </div>
  )
}

export function ProofScene() {
  return (
    <div className="w-full flex flex-col justify-center gap-2 px-4" style={{ height: H }}>
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-full bg-ink-100 text-[13px] font-medium text-ink-700">
          NJ
        </span>
        <div>
          <p className="text-[13px] font-medium text-ink-950">Nusrat Jahan</p>
          <p className="font-mono text-[11px] text-ink-500">14 helps · 4.9 rating</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {['Figma', 'Study help', 'On time', 'Verified by QR'].map((t, i) => (
          <span
            key={t}
            className="fx-pop inline-flex items-center gap-1 rounded-full bg-surface px-2 py-1 text-[11px] font-medium text-ink-700 shadow-sm"
            style={d(500 + i * 180)}
          >
            {i === 3 && <BadgeCheck size={12} strokeWidth={2} className="text-accent" />}
            {t}
          </span>
        ))}
      </div>
    </div>
  )
}

export function BloodScene() {
  return (
    <div className="w-full flex flex-col justify-center gap-2 px-3" style={{ height: H }}>
      <p className="inline-flex items-center gap-1.5 self-start rounded-full bg-urgent-tint px-2.5 py-1 text-[12px] font-medium text-urgent">
        <Droplet size={13} strokeWidth={2} className="fx-beat" />
        Urgent · O+ · Square Hospital
      </p>
      {[
        ['Sadia Islam', '1.2 km'],
        ['Arif Chowdhury', '2.0 km'],
      ].map(([name, km], i) => (
        <p
          key={name}
          className="fx-rise flex items-center justify-between rounded-xl bg-surface px-3 py-2 text-[12px] shadow-sm"
          style={d(700 + i * 300)}
        >
          <span className="text-ink-900">{name}</span>
          <span className="font-mono text-ink-500">{km}</span>
        </p>
      ))}
    </div>
  )
}

export function RelayScene() {
  const stops = ['Kuril', 'Kuratoli', 'AIUB']
  return (
    <div className="w-full relative px-5" style={{ height: H }}>
      <div className="absolute inset-x-8 top-[58px] border-t-2 border-dashed border-accent/50" />
      <div className="relative flex h-full items-center justify-between">
        {stops.map((s) => (
          <div key={s} className="flex flex-col items-center gap-2 pt-6">
            <span className="size-3 rounded-full border-2 border-surface bg-accent shadow" />
            <span className="text-[11px] text-ink-700">{s}</span>
          </div>
        ))}
      </div>
      <span className="fx-hop absolute left-[22px] top-[34px] flex size-7 items-center justify-center rounded-lg bg-surface text-ink-900 shadow">
        <Package size={15} strokeWidth={1.75} />
      </span>
    </div>
  )
}

export function SpareScene() {
  return (
    <div className="w-full flex items-center gap-4 px-4" style={{ height: H }}>
      <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden className="-rotate-90">
        <circle cx="38" cy="38" r="32" fill="none" stroke="var(--color-ink-100)" strokeWidth="6" />
        <circle
          cx="38"
          cy="38"
          r="32"
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="6"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1"
          className="fx-fill"
        />
      </svg>
      <div className="min-w-0">
        <p className="font-mono text-[22px] font-medium leading-7 text-ink-950">10 min</p>
        <p className="text-[12px] text-ink-500">free at AIUB library</p>
        <p
          className="fx-pop mt-1.5 inline-block rounded-full bg-accent-tint px-2 py-1 text-[11px] font-medium text-accent-strong"
          style={d(1100)}
        >
          3 quick asks fit
        </p>
      </div>
    </div>
  )
}

export function TwinsScene() {
  return (
    <div className="w-full relative" style={{ width: W, height: H }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden className="absolute inset-0">
        <path
          d="M14 24 C 60 24, 80 66, 120 66 L 200 66"
          pathLength={1}
          className="fx-draw"
          stroke="var(--color-accent)"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M14 108 C 60 108, 80 66, 120 66"
          pathLength={1}
          className="fx-draw"
          style={d(250)}
          stroke="var(--color-ink-700)"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        <circle cx="200" cy="66" r="4.5" fill="var(--color-accent)" />
      </svg>
      <span className="absolute left-3 top-1 text-[11px] text-ink-500">You · Bashundhara</span>
      <span className="absolute bottom-1 left-3 text-[11px] text-ink-500">Arif · Bashundhara</span>
      <span
        className="fx-pop absolute right-2 top-[78px] rounded-full bg-surface px-2 py-1 text-[11px] font-medium text-ink-700 shadow-sm"
        style={d(1100)}
      >
        Same bus · 8:10
      </span>
    </div>
  )
}
