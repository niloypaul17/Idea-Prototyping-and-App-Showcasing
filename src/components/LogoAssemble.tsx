// The Haatmilao logo for the welcome page: every time the page opens, the two links slide in from
// either side and hook together (1.5 s), then the name appears. CSS: .logo-build in welcome.css.
import { RING_L, RING_R } from './Logo'
import './welcome.css'

export function LogoAssemble({ size = 64, className = '' }: { size?: number; className?: string }) {
  return (
    <div className={`logo-build flex flex-col items-center ${className}`}>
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
      <span className="logo-word mt-2 text-[22px] font-semibold tracking-tight text-ink-950">
        Haatmilao
      </span>
    </div>
  )
}
