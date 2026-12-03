// The Haatmilao logo for the welcome page ("haat milao" = shake hands).
// The show, about 3.3 s, then the logo rests and the show plays again every CYCLE_MS:
//   1. a small 3D handshake fades and grows in,
//   2. they shake up and down,
//   3. the hands shrink away and the logo's two links fly in and hook together.
// The name under the logo fades in only the first time. CSS: .logo-build in welcome.css.
import { useEffect, useState } from 'react'
import { RING_L, RING_R } from './Logo'
import handshake from '../assets/handshake.webp'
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
        <Hands width={Math.round(size * 1.35)} />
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

// A small, soft 3D handshake (Microsoft Fluent Emoji, MIT, recoloured to a natural skin tone;
// licence in src/assets/handshake.LICENSE.txt).
function Hands({ width }: { width: number }) {
  return (
    <span className="logo-hands" aria-hidden>
      <img className="hands-shake" src={handshake} width={width} height={width} alt="" />
    </span>
  )
}
