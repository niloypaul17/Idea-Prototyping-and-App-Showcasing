// Haatmilao's own coloured reactions, drawn here (no emoji, so they look the same on every phone).
import type { ReactionKind } from '../../lib/feed'

const Face = ({ skin = '#ffc53d', shade = '#f09a1a' }) => (
  <>
    <circle cx="12" cy="12" r="11" fill={skin} />
    <path d="M1.3 14.5A11 11 0 0 0 22.7 14.5 12.5 12.5 0 0 1 1.3 14.5Z" fill={shade} />
    <ellipse cx="8" cy="4.8" rx="3.6" ry="1.7" transform="rotate(-24 8 4.8)" fill="#fff" fillOpacity="0.5" />
  </>
)
const ink = '#4a2206'
const line = { fill: 'none', stroke: ink, strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const HEART = 'M12 19.2C5.6 14.9 4.6 11.9 5.2 9.6 5.9 6.9 9.7 6 12 9 14.3 6 18.1 6.9 18.8 9.6 19.4 11.9 18.4 14.9 12 19.2Z'

const ART: Record<ReactionKind, React.ReactNode> = {
  like: (
    <>
      <circle cx="12" cy="12" r="11" fill="#0f8178" />
      <path d="M1.3 14.5A11 11 0 0 0 22.7 14.5 12.5 12.5 0 0 1 1.3 14.5Z" fill="#075f59" />
      <path d="M6 11h2.4v7H6.8A.8.8 0 0 1 6 17.200Zm3.400 0 2.700-5.300c1.600 0 2.200 1.100 1.900 2.400L13.500 10h3.600c1 0 1.700.9 1.500 1.900l-1 4.600c-.2.9-.9 1.500-1.800 1.500H9.400Z" fill="#fff" className="rf rf-thumb" />
    </>
  ),
  love: (
    <>
      <circle cx="12" cy="12" r="11" fill="#e8452f" />
      <path d="M1.3 14.5A11 11 0 0 0 22.7 14.5 12.5 12.5 0 0 1 1.3 14.5Z" fill="#bf2d1b" />
      <path d={HEART} fill="#fff" className="rf rf-heart" />
    </>
  ),
  haha: (
    <g className="rf rf-rock">
      <Face />
      <path d="M5.800 9.700 8.300 8l1.400 2M18.200 9.700 15.700 8l-1.400 2" {...line} />
      <g className="rf rf-laugh">
        <path d="M6 12.700h12a6 6 0 0 1-12 0Z" fill={ink} />
        <path d="M8.500 17.400a4.500 4.500 0 0 1 7 0 6 6 0 0 1-7 0Z" fill="#e8452f" />
      </g>
    </g>
  ),
  wow: (
    <>
      <Face />
      <path d="M6.500 6.800q1.500-1.500 3 0M14.500 6.800q1.500-1.500 3 0" {...line} strokeWidth={1.4} className="rf rf-lift" />
      <circle cx="8" cy="10.300" r="1.500" fill={ink} />
      <circle cx="16" cy="10.300" r="1.500" fill={ink} />
      <ellipse cx="12" cy="16.300" rx="2.700" ry="3.300" fill={ink} className="rf rf-gasp" />
    </>
  ),
  sad: (
    <>
      <Face />
      <path d="m6 8.600 3-1.100M18 8.600l-3-1.100" {...line} strokeWidth={1.4} />
      <circle cx="8" cy="11" r="1.400" fill={ink} />
      <circle cx="16" cy="11" r="1.400" fill={ink} />
      <path d="M8.500 17.500q3.500-3.200 7 0" {...line} />
      <path d="M17.200 13q2.200 3 0 4.200-2.200-1.200 0-4.200Z" fill="#2b8fd0" className="rf rf-tear" />
    </>
  ),
  care: (
    <>
      <Face />
      <path d="M6.600 8.800q1.300 1.300 2.600 0M14.800 8.800q1.300 1.300 2.600 0" {...line} />
      <path d="M10.300 10.900q1.700 1.300 3.400 0" {...line} strokeWidth={1.4} />
      <path d="M12 21.500c-4.200-2.700-4.900-4.700-4.400-6.200.5-1.700 3-2.200 4.400-.3 1.400-1.900 3.900-1.400 4.400.3.500 1.500-.2 3.500-4.400 6.200Z" fill="#e8452f" className="rf rf-hug" />
      <path d="M4.300 16.200q2.200-.9 3.600 1.500M19.700 16.200q-2.200-.9-3.600 1.500" stroke="#f09a1a" strokeWidth="3" strokeLinecap="round" fill="none" />
    </>
  ),
  angry: (
    <g className="rf rf-rage">
      <Face skin="#f4694c" shade="#cf3a22" />
      <path d="m5.500 7.600 4.200 2M18.500 7.600l-4.200 2" {...line} strokeWidth={2} />
      <circle cx="8.300" cy="11.600" r="1.400" fill={ink} />
      <circle cx="15.700" cy="11.600" r="1.400" fill={ink} />
      <path d="M8.300 17.300q3.700-2.800 7.400 0" {...line} strokeWidth={2} />
    </g>
  ),
}

export function ReactionFace({ kind, size = 20, label }: { kind: ReactionKind; size?: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {ART[kind]}
    </svg>
  )
}
