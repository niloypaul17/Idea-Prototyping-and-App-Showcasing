import { NavLink, useLocation } from 'react-router'
import { SECTION_TABS, tabFor } from './navItems'
import { t as tr } from '../lib/i18n'

// A scrollable row of sub-tabs at the top of a section: Help = Nearby, Ask, My way, Spare minutes,
// Quick scan, Active now; Games = Games, Daily games. Shown only on the section's own screens,
// not on a single request, game or tour page.
export function SectionTabs() {
  const path = useLocation().pathname
  const tabs = SECTION_TABS[tabFor(path) ?? '']
  if (!tabs?.some((t) => t.to === path)) return null
  return (
    <nav aria-label={tr('Section')} className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-1 pt-3 md:px-6">
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end
          className={({ isActive }) =>
            `flex h-9 shrink-0 items-center rounded-[10px] px-3 text-[13px] font-medium transition-colors ${
              isActive
                ? 'bg-ink-950 text-paper'
                : 'glass-lite text-ink-700 hover:text-ink-950'
            }`
          }
        >
          {tr(t.label)}
        </NavLink>
      ))}
    </nav>
  )
}
