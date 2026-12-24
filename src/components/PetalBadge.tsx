// Haatmilao's own badge: a marigold (the flower of our garlands) with a section's icon in the middle.
// On the welcome page the badges are strung along the wave like a garland (RibbonScene.tsx), on Home they open the
// parts of the app. The colour comes from the section class (.sec-help and so on, src/index.css).
import type { ComponentType } from 'react'
import './petal.css'

/** A ring of `n` round petals as one closed line, centred on 0,0. */
export function petals(n: number, r: number) {
  const p = (i: number) => {
    const a = (i / n) * Math.PI * 2
    return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
  }
  const bump = (r * Math.sin(Math.PI / n) * 1.12).toFixed(2)
  return `M${p(0)}${Array.from({ length: n }, (_, i) => `A${bump} ${bump} 0 0 1 ${p(i + 1)}`).join('')}Z`
}
const OUTER = petals(14, 25)
const INNER = petals(12, 20.5)

type Mark = ComponentType<{ x?: number; y?: number; size?: number; strokeWidth?: number; className?: string }> // a lucide icon or our own (NowGlyphs)

/** The drawing alone, 60 wide around 0,0, for use inside an <svg>. */
export function Petals({ icon: Icon }: { icon: Mark }) {
  return (
    <>
      <g className="petal-spin">
        <path d={OUTER} className="petal-outer" />
        <path d={INNER} className="petal-inner" />
      </g>
      <circle r="16.5" className="petal-face" />
      <path d="M-11.5 -8.5A14.5 14.5 0 0 1 9 -11.5" className="petal-shine" />
      <Icon x={-10} y={-10} size={20} strokeWidth={2} className="petal-icon" />
    </>
  )
}

export function PetalBadge({ icon, size = 60, className = '' }: { icon: Mark; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="-30 -30 60 60" className={`petal-badge ${className}`} aria-hidden>
      <Petals icon={icon} />
    </svg>
  )
}
