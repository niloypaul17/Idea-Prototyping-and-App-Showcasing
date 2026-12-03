// The Haatmilao logo for the welcome page ("haat milao" = shake hands). Pure CSS motion (welcome.css):
//   1. once, on arrival: the logo's two links fly in and hook together, then the name fades in;
//   2. then on a loop (every 8 s): the logo turns into lines, the lines redraw as two hands
//      (green and graphite = two people), the hands shake, and the lines turn back into the logo.
import { RING_L, RING_R } from './Logo'
import './welcome.css'

// Line-drawn handshake from the Lucide icon set (ISC licence, the same icons the app uses),
// split into the two hands so each can have its own colour.
const HAND_GREEN = ['M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3', 'M3 4h8']
const HAND_DARK = [
  'm11 17 2 2a1 1 0 1 0 3-3',
  'm14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4',
  'm21 3 1 11h-2',
]

export function LogoAssemble({ size = 64, className = '' }: { size?: number; className?: string }) {
  return (
    <div className={`logo-build flex flex-col items-center ${className}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          className="logo-click text-accent"
          width={size}
          height={size}
          viewBox="40 48 176 160"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={5}
          role="img"
          aria-label="Haatmilao"
        >
          {/* each link flies in; then its fill fades and its outline undraws/redraws (pathLength=1 for the dash maths) */}
          <path className="ring-l logo-line" d={RING_L} pathLength={1} />
          <path className="ring-r logo-line" d={RING_R} pathLength={1} />
        </svg>
        <svg
          className="logo-hands"
          width={size * 1.15}
          height={size * 1.15}
          viewBox="0 0 24 24"
          fill="none"
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <g className="hands-shake">
            {HAND_DARK.map((d) => (
              <path key={d} className="hand-line" d={d} pathLength={1} stroke="#2a2925" />
            ))}
            {HAND_GREEN.map((d) => (
              <path
                key={d}
                className="hand-line"
                d={d}
                pathLength={1}
                stroke="var(--color-accent)"
              />
            ))}
          </g>
        </svg>
      </div>
      <span className="logo-word mt-2 text-[22px] font-semibold tracking-tight text-ink-950">
        Haatmilao
      </span>
    </div>
  )
}
