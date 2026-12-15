// The two "right now" buttons (owner, 3 Dec), the same look everywhere so they're easy to spot:
//   Active now (green linked-squares icon, with a count): helps, relay legs and tours still going on -> /active
//   Quick scan (amber ripple icon): open requests near you, from any circle that shares them -> /scan
// NowTiles = two big cards on Home · NowIcons = Active now in the phone top bar (Quick scan is in Ask) ·
// NowRows = two rows at the top of the laptop sidebar.
import { NavLink, Link } from 'react-router'
import { ActiveGlyph, ScanGlyph } from './NowGlyphs'
import { useActive } from '../hooks/useActive'

// coloured icon chip: green for Active now, amber for Quick scan
const CHIP = {
  active: 'bg-accent-tint text-accent-strong',
  scan: 'bg-caution-tint text-caution',
}

function Badge({ count, className = '' }: { count: number; className?: string }) {
  if (count === 0) return null
  return (
    <span
      className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-urgent px-1 text-[12px] font-semibold leading-none text-white tabular-nums ${className}`}
    >
      {count > 9 ? '9+' : count}
    </span>
  )
}

export function NowTiles() {
  const { items, count } = useActive()
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Link
        to="/active"
        className="glass flex items-center gap-3 rounded-2xl p-3 transition-transform active:scale-[0.98]"
      >
        <span
          className={`relative flex size-11 shrink-0 items-center justify-center rounded-[12px] ${CHIP.active}`}
        >
          <ActiveGlyph size={22} />
          <Badge count={count} className="absolute -top-1.5 -right-1.5" />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-ink-950">Active now</span>
          <span className="block truncate text-xs text-ink-500">
            {items === null ? ' ' : count === 0 ? 'All quiet' : `${count} going on`}
          </span>
        </span>
      </Link>
      <Link
        to="/scan"
        className="glass flex items-center gap-3 rounded-2xl p-3 transition-transform active:scale-[0.98]"
      >
        <span
          className={`flex size-11 shrink-0 items-center justify-center rounded-[12px] ${CHIP.scan}`}
        >
          <ScanGlyph size={22} />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-ink-950">Quick scan</span>
          <span className="block truncate text-xs text-ink-500">Help nearby, any community</span>
        </span>
      </Link>
    </div>
  )
}

export function NowIcons() {
  const { count, fresh } = useActive()
  // Every few seconds the icon opens into a pill that says "Active now", then closes again (owner,
  // 7 Dec; CSS .now-pill in index.css, still for reduced motion). The count badge or dot on top
  // flashes only when something is new since you last opened Active now.
  return (
    <Link
      to="/active"
      aria-label={`Active now: ${count} going on${fresh ? ', something new' : ''}`}
      className={`now-pill relative flex h-8 items-center rounded-full px-[7.5px] ${CHIP.active}`}
    >
      <ActiveGlyph size={17} />
      <span className="now-pill-label text-[13px] font-semibold" aria-hidden>
        Active now
      </span>
      {count > 0 ? (
        <Badge count={count} className={`absolute -top-1 -right-1.5 ${fresh ? 'now-flash' : ''}`} />
      ) : (
        fresh && <span className="now-dot now-flash absolute -top-0.5 -right-0.5" aria-hidden />
      )}
    </Link>
  )
}

export function NowRows() {
  const { count } = useActive()
  const row = ({ isActive }: { isActive: boolean }) =>
    `flex h-9 items-center gap-2.5 rounded-[8px] px-1.5 text-[13px] font-semibold transition-colors ${
      isActive
        ? 'bg-surface/80 text-ink-950 shadow-[inset_0_1px_0_white,0_1px_3px_rgb(27_26_23/0.1)]'
        : 'text-ink-900 hover:bg-surface/50'
    }`
  return (
    <ul className="space-y-0.5">
      <li>
        <NavLink to="/active" className={row}>
          <span className={`flex size-6 items-center justify-center rounded-[7px] ${CHIP.active}`}>
            <ActiveGlyph size={15} />
          </span>
          Active now
          <Badge count={count} className="ml-auto" />
        </NavLink>
      </li>
      <li>
        <NavLink to="/scan" className={row}>
          <span className={`flex size-6 items-center justify-center rounded-[7px] ${CHIP.scan}`}>
            <ScanGlyph size={15} />
          </span>
          Quick scan
        </NavLink>
      </li>
    </ul>
  )
}
