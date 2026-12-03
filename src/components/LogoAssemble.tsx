// The Haatmilao logo for the welcome page. On a person's first ever visit the two links slide in from
// either side and hook together, then the name appears. After that it simply shows the finished logo.
// "Seen" is remembered in localStorage (key hm-logo-seen). CSS: .logo-build in welcome.css.
import { useEffect, useState } from 'react'
import { RING_L, RING_R } from './Logo'
import './welcome.css'

const KEY = 'hm-logo-seen'

function firstVisit() {
  try {
    return !localStorage.getItem(KEY) && !matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false // private mode without storage: just show the logo
  }
}

export function LogoAssemble({ size = 64, className = '' }: { size?: number; className?: string }) {
  const [build] = useState(firstVisit)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* storage blocked: nothing to remember */
    }
  }, [])

  return (
    <div className={`flex flex-col items-center ${build ? 'logo-build' : ''} ${className}`}>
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
