// Small moving parts used on many screens: a tick that draws itself, a row that folds away when it is
// removed, and faces that fan out. With "reduce motion" on they just change (motion.css, and the check below).
import { Avatar } from './ui'
import { num } from '../lib/i18n'
import './motion.css'

/** Fold a removed row away, then carry on; the rows below slide up. */
// eslint-disable-next-line react-refresh/only-export-components
export async function foldAway(from: Element | null) {
  const row = from?.closest<HTMLElement>('[data-row]')
  if (!row?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  row.style.overflow = 'hidden'
  await row
    .animate([{ height: `${row.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0, paddingBlock: 0, marginBlock: 0 }], { duration: 190, easing: 'ease-out', fill: 'forwards' })
    .finished.catch(() => {})
}

/** The tick mark itself: it draws when `on` becomes true. */
export const TickMark = ({ on, size = 16 }: { on: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" className={`tick ${on ? 'is-on' : ''}`} aria-hidden>
    <path d="M5 12.5 10 17.5 19.5 7" pathLength={1} />
  </svg>
)

export function TickBox({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={label} onClick={onToggle} className="-my-2 -ml-2 grid size-11 shrink-0 place-items-center">
      <span className={`grid size-6 place-items-center rounded-lg border transition-colors ${on ? 'border-accent-strong bg-accent text-on-accent' : 'border-ink-300 bg-surface/70'}`}>
        <TickMark on={on} />
      </span>
    </button>
  )
}

/** Up to `max` faces, overlapping; they fan out as they appear and when you point at them. */
export function Faces({ people, max = 4, size = 30 }: { people: { name: string; photo?: string | null }[]; max?: number; size?: number }) {
  if (!people.length) return null
  return (
    <span className="faces" aria-hidden>
      {people.slice(0, max).map((p, i) => (
        <span key={i} style={{ animationDelay: `${i * 45}ms` }}>
          <Avatar name={p.name} photo={p.photo} size={size} />
        </span>
      ))}
      {people.length > max && (
        <span className="faces-more" style={{ height: size, minWidth: size, animationDelay: `${max * 45}ms` }}>+{num(people.length - max)}</span>
      )}
    </span>
  )
}
