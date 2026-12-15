// Small animated "scenes" inside the welcome page's feature cards (data in featureCards.tsx).
// Each scene shows its finished state; the fx-* classes (welcome.css) play the animation
// only while its card is at the front of the ring.
import type { CSSProperties } from 'react'
import { BadgeCheck, Briefcase, Building2, MapPin } from 'lucide-react'
import { AiGlyph } from './NowGlyphs'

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
        className="tabular-nums fx-pop absolute right-1 bottom-2 rounded-md bg-surface px-2 py-1 text-[12px] text-accent-strong shadow-sm"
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
        {['Study help', '15 min', '1 Shabash point', 'AIUB library'].map((t, i) => (
          <span
            key={t}
            className="fx-pop rounded-md bg-accent-tint px-2 py-1 text-[12px] font-medium text-accent-strong"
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
        <span className="flex size-8 items-center justify-center rounded-full bg-accent text-on-accent">
          <BadgeCheck size={18} strokeWidth={1.75} />
        </span>
        <span className="text-[12px] font-medium text-ink-900">Handshake done</span>
        <span className="tabular-nums text-[12px] text-ink-500">1 Shabash point earned</span>
      </div>
    </div>
  )
}

export function CreditsScene() {
  return (
    <div className="w-full flex flex-col justify-center px-4" style={{ height: H }}>
      <p className="text-[12px] text-ink-500">Your balance</p>
      <div className="flex items-baseline gap-1.5">
        <span className="relative inline-block h-[40px] overflow-hidden text-[34px] font-medium leading-[40px] tabular-nums text-ink-950">
          <span className="fx-roll block">
            <span className="block">5</span>
            <span className="block">4</span>
          </span>
        </span>
        <span className="text-[13px] text-ink-500">Shabash points</span>
      </div>
      <p
        className="fx-rise mt-2 flex items-center justify-between rounded-xl bg-surface px-3 py-2 text-[12px] shadow-sm"
        style={d(1000)}
      >
        <span className="text-ink-700">Walked Tanvir to Kuratoli</span>
        <span className="tabular-nums font-medium text-accent-strong">+1</span>
      </p>
    </div>
  )
}

export function ProofScene() {
  return (
    <div className="w-full flex flex-col justify-center gap-2 px-4" style={{ height: H }}>
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-full bg-ink-100 text-[13px] font-medium text-ink-700">
          NP
        </span>
        <div>
          <p className="text-[13px] font-medium text-ink-950">Rafi Hasan</p>
          <p className="tabular-nums text-[12px] text-ink-500">14 helps · 4.9 rating</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {['Figma', 'Study help', 'On time', 'Verified by QR'].map((t, i) => (
          <span
            key={t}
            className="fx-pop inline-flex items-center gap-1 rounded-md bg-surface px-2 py-1 text-[12px] font-medium text-ink-700 shadow-sm"
            style={d(500 + i * 180)}
          >
            {i === 3 && <BadgeCheck size={12} strokeWidth={2} className="text-accent-strong" />}
            {t}
          </span>
        ))}
      </div>
    </div>
  )
}

export function GamesScene() {
  const rows: [string, string][] = [
    ['Safe or Not?', '10/10'],
    ['How Far?', '8/10'],
    ['Twin Trails', '9/10'],
  ]
  return (
    <div className="w-full flex flex-col justify-center gap-1.5 px-3" style={{ height: H }}>
      {rows.map(([name, score], i) => (
        <p
          key={name}
          className="fx-rise flex items-center justify-between rounded-xl bg-surface px-3 py-1.5 text-[12px] shadow-sm"
          style={d(300 + i * 250)}
        >
          <span className="text-ink-900">{name}</span>
          <span className="tabular-nums text-ink-500">{score}</span>
        </p>
      ))}
      <span
        className="fx-pop self-end rounded-md bg-accent-tint px-2 py-1 text-[12px] font-medium text-accent-strong"
        style={d(1300)}
      >
        Played today · streak kept
      </span>
    </div>
  )
}

export function AiScene() {
  return (
    <div className="w-full flex flex-col justify-center gap-2 px-3" style={{ height: H }}>
      <p className="fx-type self-end rounded-2xl rounded-br-md bg-ink-950 px-3 py-2 text-[12px] leading-4 text-paper">
        How do I send a book by relay?
      </p>
      <p
        className="fx-rise flex items-start gap-2 self-start rounded-2xl rounded-bl-md bg-surface px-3 py-2 text-[12px] leading-4 text-ink-900 shadow-sm"
        style={d(1500)}
      >
        <AiGlyph size={14} className="mt-0.5 shrink-0 text-accent-strong" />
        <span>Open Ask, pick Relay, and set where it starts and ends.</span>
      </p>
    </div>
  )
}

export function ToursScene() {
  const rows: [string, string][] = [
    ['Sajek Valley', '12 to 13 Dec'],
    ['Meet at Kuril bus stop', '6:30 am'],
  ]
  return (
    <div className="w-full flex flex-col justify-center gap-2 px-3" style={{ height: H }}>
      <p className="flex items-center gap-1.5 px-1 text-[12px] font-medium text-ink-950">
        <MapPin size={12} strokeWidth={2} className="text-accent-strong" />
        Sajek weekend
      </p>
      {rows.map(([what, when], i) => (
        <p
          key={what}
          className="fx-rise flex items-center justify-between rounded-xl bg-surface px-3 py-1.5 text-[12px] shadow-sm"
          style={d(300 + i * 250)}
        >
          <span className="text-ink-900">{what}</span>
          <span className="tabular-nums text-ink-500">{when}</span>
        </p>
      ))}
      <div className="fx-pop flex items-center gap-1.5 px-1" style={d(1200)}>
        {['NP', 'AS'].map((n) => (
          <span
            key={n}
            className="flex size-6 items-center justify-center rounded-full bg-ink-100 text-[12px] font-medium text-ink-700"
          >
            {n}
          </span>
        ))}
        <span className="text-[12px] text-ink-500">Rafi and Tanvir are going</span>
      </div>
    </div>
  )
}

export function OpportunitiesScene() {
  return (
    <div className="w-full flex flex-col justify-center gap-2 px-3" style={{ height: H }}>
      <div
        className="fx-rise flex items-center gap-2.5 rounded-xl bg-surface px-3 py-2 shadow-sm"
        style={d(200)}
      >
        <span className="flex size-8 items-center justify-center rounded-[10px] bg-accent-tint text-accent-strong">
          <Briefcase size={15} strokeWidth={1.75} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[12px] font-medium text-ink-950">
            Part-time maths tutor
          </span>
          <span className="block text-[12px] text-ink-500">Kuril · posted by a member</span>
        </span>
      </div>
      <span
        className="fx-pop self-start rounded-md bg-accent-tint px-2 py-1 text-[12px] font-medium text-accent-strong"
        style={d(1100)}
      >
        CV shared only with the poster
      </span>
    </div>
  )
}

export function StreakScene() {
  const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
  return (
    <div className="w-full flex flex-col justify-center gap-2.5 px-4" style={{ height: H }}>
      <p className="text-[12px] text-ink-500">Your streak this week</p>
      <div className="flex gap-1.5">
        {days.map((day, i) => (
          <span
            key={i}
            className={`flex size-6 items-center justify-center rounded-full text-[12px] font-medium ${
              i < 5 ? 'fx-pop bg-accent text-on-accent' : 'bg-ink-100 text-ink-500'
            }`}
            style={i < 5 ? d(200 + i * 160) : undefined}
          >
            {day}
          </span>
        ))}
      </div>
      <p
        className="fx-rise flex items-center justify-between rounded-xl bg-surface px-3 py-1.5 text-[12px] shadow-sm"
        style={d(1200)}
      >
        <span className="text-ink-700">Helped on 5 days</span>
        <span className="tabular-nums font-medium text-accent-strong">+2 bonus</span>
      </p>
    </div>
  )
}

export function ToLetScene() {
  return (
    <div className="w-full flex flex-col justify-center gap-2 px-3" style={{ height: H }}>
      <div
        className="fx-rise flex items-center gap-2.5 rounded-xl bg-surface px-3 py-2 shadow-sm"
        style={d(200)}
      >
        <span className="flex size-8 items-center justify-center rounded-[10px] bg-accent-tint text-accent-strong">
          <Building2 size={15} strokeWidth={1.75} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[12px] font-medium text-ink-950">Room for a student</span>
          <span className="block text-[12px] text-ink-500">Kuratoli · 3 photos</span>
        </span>
      </div>
      <span
        className="fx-pop self-start rounded-md bg-accent-tint px-2 py-1 text-[12px] font-medium text-accent-strong"
        style={d(1100)}
      >
        Never pay just to see it
      </span>
    </div>
  )
}
