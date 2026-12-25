// What moves behind the + of the stories (owner, 25 Dec): an afternoon on the river. The + is the sun with turning rays, kites
// go up behind it, a boat crosses below. Drawn here, no files to load; stories.css moves it, and it stands still for people
// who ask for less motion.
import { Plus } from 'lucide-react'

const KITES = [
  { at: '16%', size: 20, wait: '-1s', one: '#e8452f', two: '#ffc23d' },
  { at: '62%', size: 16, wait: '-4.4s', one: '#f7f2e4', two: '#2a8047' },
  { at: '40%', size: 13, wait: '-7s', one: '#ffc23d', two: '#1a76ab' },
]

export function AddScene() {
  return (
    <span className="add-scene">
      <span aria-hidden className="add-back">
        {KITES.map((k) => (
          <span key={k.at} className="add-kite" style={{ left: k.at, animationDelay: k.wait }}>
            <svg viewBox="0 0 20 40" width={k.size} style={{ animationDelay: k.wait }}>
              <path d="M10 0 20 11 10 24 0 11Z" fill={k.one} />
              <path d="M10 0v24L0 11Z" fill={k.two} />
              <path d="M10 24q5 4 0 8t0 8" fill="none" stroke={k.one} strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>
        ))}
        <svg viewBox="-50 -50 100 100" className="add-rays">
          {Array.from({ length: 12 }, (_, i) => <path key={i} d="M-4.500-26 0-47 4.500-26Z" transform={`rotate(${i * 30})`} fill="#ffc23d" opacity={i % 2 ? 0.55 : 0.95} />)}
        </svg>
        <svg viewBox="0 0 240 24" className="add-wave is-far"><path d="M0 8q15-8 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0v16H0Z" /></svg>
        <span className="add-boat">
          <svg viewBox="0 0 44 30" width="36">
            <path d="M20 2v17h13Q31 8 20 2Z" fill="#f7f2e4" />
            <path d="M18 5v14H9q2-9 9-14Z" fill="#e8452f" />
            <path d="M2 19q20 5 40-1-4 11-12 11H13Q5 29 2 19Z" fill="#5b3417" />
          </svg>
        </span>
        <svg viewBox="0 0 240 24" className="add-wave"><path d="M0 8q15-8 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0v16H0Z" /></svg>
      </span>
      <span className="add-sun"><Plus size={22} strokeWidth={2.4} aria-hidden /></span>
    </span>
  )
}
