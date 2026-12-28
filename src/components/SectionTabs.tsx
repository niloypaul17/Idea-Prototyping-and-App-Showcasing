import { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'
import { parentOf, placeOf, SECTION_TABS, tabFor } from './navItems'
import { t as tr } from '../lib/i18n'
import { useGoUp } from '../lib/trail'

// A scrollable row of sub-tabs at the top of a section: Help = Nearby, Ask, My way, Spare minutes,
// Quick scan, Active now; Games = Games, Daily games, My games (computers). Shown only on the section's own screens,
// not on a single request, game or tour page. The open one has the section's colour.
export function SectionTabs() {
  const path = useLocation().pathname
  const up = useGoUp()
  // the open tab may be past the edge on a phone
  const row = useRef<HTMLElement>(null)
  useEffect(() => {
    const open = row.current?.querySelector<HTMLElement>('[aria-current]')
    if (open && row.current) row.current.scrollLeft = open.offsetLeft - (row.current.clientWidth - open.offsetWidth) / 2
  }, [path])
  const tabs = SECTION_TABS[tabFor(path) ?? '']
  if (!tabs?.some((t) => t.to === path)) return null
  return (
    <nav
      ref={row}
      aria-label={tr('Section')} className={`${placeOf(path).sec} no-scrollbar relative flex gap-1.5 overflow-x-auto px-4 pt-3 md:px-6`}>
      {tabs.map(({ to, label, icon: Icon, pc }) => (
        <NavLink
          key={to}
          to={to}
          end
          // tab to tab takes the place of the open one, so the phone's back leaves the section in one step
          replace={parentOf(path) === tabFor(path)}
          onClick={(e) => {
            if (to !== parentOf(path) || e.ctrlKey || e.metaKey || e.shiftKey) return
            e.preventDefault()
            up()
          }}
          className={({ isActive }) =>
            `${pc ? 'hidden lg:flex' : 'flex'} h-11 shrink-0 items-center gap-2 rounded-[14px] px-3.5 text-[15px] font-semibold transition-colors ${
              isActive ? 'bg-(--sec) text-(--on-sec)' : 'glass-lite text-ink-900'
            }`
          }
        >
          <Icon size={17} aria-hidden />
          {tr(label)}
        </NavLink>
      ))}
    </nav>
  )
}
