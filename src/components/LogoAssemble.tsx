// The Haatmilao logo for the welcome page ("haat milao" = shake hands).
// The show, about 3.3 s, then the logo rests and the show plays again every CYCLE_MS:
//   1. two hands (green and graphite = two people) slide in and clasp,
//   2. they shake up and down,
//   3. the hands shrink away and the logo's two links fly in and hook together.
// The name under the logo fades in only the first time. CSS: .logo-build in welcome.css.
import { useEffect, useState } from 'react'
import { RING_L, RING_R } from './Logo'
import './welcome.css'

const CYCLE_MS = 7500 // one show + a few seconds of the finished logo

export function LogoAssemble({ size = 64, className = '' }: { size?: number; className?: string }) {
  // Changing `round` re-mounts the logo box, which restarts its CSS animations.
  const [round, setRound] = useState(0)
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) setRound((r) => r + 1)
    }, CYCLE_MS)
    return () => clearInterval(id)
  }, [])

  return (
    <div className={`logo-build flex flex-col items-center ${className}`}>
      <div key={round} className="relative" style={{ width: size, height: size }}>
        <Hands width={size * 2.1} />
        <svg
          className="logo-click text-accent"
          width={size}
          height={size}
          viewBox="40 48 176 160"
          fill="currentColor"
          role="img"
          aria-label="Haatmilao"
        >
          <path className="ring-l" d={RING_L} />
          <path className="ring-r" d={RING_R} />
        </svg>
      </div>
      <span className="logo-word mt-2 text-[22px] font-semibold tracking-tight text-ink-950">
        Haatmilao
      </span>
    </div>
  )
}

// Two simple, flat hands in a handshake: sleeve cuff + palm for each; the graphite hand's fingers wrap
// over the green palm, and the green thumb rests on top of the graphite hand.
function Hands({ width }: { width: number }) {
  const sep = { stroke: 'white', strokeWidth: 1.5 } // thin white line keeps fingers apart
  return (
    <svg
      className="logo-hands"
      width={width}
      height={(width * 64) / 120}
      viewBox="0 0 120 64"
      aria-hidden
    >
      <g className="hands-shake">
        <g className="hand-l">
          <rect x="0" y="21" width="26" height="24" rx="5" fill="var(--color-accent-strong)" />
          <rect x="21" y="17" width="42" height="32" rx="13" fill="var(--color-accent)" />
        </g>
        <g className="hand-r">
          <rect x="94" y="21" width="26" height="24" rx="5" fill="#1b1a17" />
          <rect x="57" y="17" width="42" height="32" rx="13" fill="#2a2925" />
          {/* fingers wrapping over the green hand */}
          {[22, 30, 38].map((y) => (
            <rect key={y} x="36" y={y} width="34" height="8" rx="4" fill="#3a3833" {...sep} />
          ))}
        </g>
        {/* green thumb on top of the graphite hand (moves with the green hand) */}
        <g className="hand-l">
          <rect x="45" y="10" width="26" height="11" rx="5.5" fill="var(--color-accent)" {...sep} />
        </g>
      </g>
    </svg>
  )
}
