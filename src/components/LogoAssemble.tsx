// The Haatmilao logo for the welcome page ("haat milao" = shake hands). Pure CSS motion (welcome.css),
// one 9 s loop that starts as the page opens:
//   lines draw two hands (green and graphite = two people) -> they shake -> the lines become the logo
//   -> the logo rests -> it turns back into lines and the hands return. The name fades in once.
import { LOGO_PATHS, LOGO_VIEWBOX } from './Logo'
import './welcome.css'

// Line-drawn handshake from the Lucide icon set (ISC licence, the same icons the app uses),
// split into the two hands so each can have its own colour.
const HAND_GREEN = ['M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3', 'M3 4h8']
const HAND_DARK = [
  'm11 17 2 2a1 1 0 1 0 3-3',
  'm14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4',
  'm21 3 1 11h-2',
]

// inline = small logo + name side by side, for the app's top bar and side bar (the name stays still).
// bare = the mark only, no name (the sign-in ring's middle).
// fromRest = the loop starts on the finished logo instead of the hands (welcome.css .logo-from-rest),
// for a logo that has just arrived whole from another page.
export function LogoAssemble({
  size = 64,
  inline = false,
  bare = false,
  fromRest = false,
  className = '',
}: {
  size?: number
  inline?: boolean
  bare?: boolean
  fromRest?: boolean
  className?: string
}) {
  return (
    <div
      className={`logo-build flex items-center ${inline ? 'gap-2' : 'flex-col'} ${fromRest ? 'logo-from-rest' : ''} ${className}`}
    >
      {/* logo-mark: the square the logo sits in (LeaveOverlay measures it to fly onto it) */}
      <div className="logo-mark relative" style={{ width: size, height: size }}>
        <svg
          className="logo-click text-accent-strong"
          width={size}
          height={size}
          viewBox={LOGO_VIEWBOX}
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={5}
          role="img"
          aria-label="Haatmilao"
        >
          {/* each shape's outline draws, then it fills; later it empties and undraws (pathLength=1 for the dash maths) */}
          {LOGO_PATHS.map((d) => (
            <path key={d} className="logo-line" d={d} pathLength={1} />
          ))}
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
              <path
                key={d}
                className="hand-line"
                d={d}
                pathLength={1}
                style={{ stroke: 'var(--hand-dark)' }}
              />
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
      {bare ? null : inline ? (
        <span className="text-[18px] font-semibold tracking-tight text-ink-950">Haatmilao</span>
      ) : (
        <span className="logo-word mt-2 text-[22px] font-semibold tracking-tight text-ink-950">
          Haatmilao
        </span>
      )}
    </div>
  )
}
