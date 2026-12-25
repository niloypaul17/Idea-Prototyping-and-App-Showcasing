import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useLocation } from 'react-router'
import { Monitor, Moon, Sun, X } from 'lucide-react'
import { LogoAssemble } from './LogoAssemble'
import { CreateMenu } from './CreateMenu'
import { LangSwitch } from './LangSwitch'
import { StreakChip } from './StreakCard'
import { NavIcon } from './AppShell'
import { ADMIN_ROW, DRAWER_ROWS, SHORTCUTS } from './navItems'
import { useSession } from '../hooks/useSession'
import { useTheme, type ThemePref } from '../lib/theme'
import './drawer.css'
import { t } from '../lib/i18n'

const CLOSE_MS = 160 // matches drawer-out in drawer.css
const THEMES: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'Auto', icon: Monitor },
]

// Phone side bar: slides in from the left, opened by the three bars in the top bar. It has only what is NOT on Home and not
// in the two bars (owner, 25 Dec). Closes with ✕, Escape, a tap outside, a swipe left, or by choosing a screen.
export function SideDrawer({ onClose }: { onClose: () => void }) {
  const [closing, setClosing] = useState(false)
  const { isAppAdmin } = useSession()
  const { pref, setPref } = useTheme()
  const where = useLocation().pathname
  const first = useRef(where)
  const swipe = useRef({ x: 0, id: -1 })
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  const close = useCallback(() => {
    setClosing(true)
    window.setTimeout(() => closeRef.current(), CLOSE_MS)
  }, [])

  // choosing a screen changes the path: slide away
  useEffect(() => {
    if (where !== first.current) close()
  }, [where, close])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [close])

  const down = (e: PointerEvent) => (swipe.current = { x: e.clientX, id: e.pointerId })
  const up = (e: PointerEvent) => {
    if (e.pointerId === swipe.current.id && swipe.current.x - e.clientX > 60) close()
  }

  return createPortal(
    <div className={closing ? 'drawer-closing' : ''}>
      <div className="drawer-scrim" onClick={close} aria-hidden />
      <aside
        className="drawer glass-strong"
        role="dialog"
        aria-modal="true"
        aria-label={t('Menu')}
        onPointerDown={down}
        onPointerUp={up}
      >
        <div className="flex items-center">
          <LogoAssemble size={26} inline />
          <StreakChip className="ml-3" />
          <button
            type="button"
            onClick={close}
            aria-label={t('Close menu')}
            className="ml-auto flex size-10 items-center justify-center rounded-full text-ink-700 hover:bg-surface/60"
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-3">
          <CreateMenu />
        </div>

        <nav className="mt-3 flex-1" aria-label={t('Menu')}>
          <ul className="grid grid-cols-2 gap-1.5">
            {SHORTCUTS.map(({ to, label, icon, sec }) => (
              <li key={to}>
                <NavLink to={to} className="glass-lite flex h-full min-h-[70px] flex-col justify-between gap-1.5 rounded-[14px] p-2.5 text-[14px] font-medium leading-[18px] text-ink-950">
                  <NavIcon icon={icon} sec={sec} />
                  {t(label)}
                </NavLink>
              </li>
            ))}
          </ul>
          <ul className="mt-2.5 space-y-0.5">
            {[...DRAWER_ROWS, ...(isAppAdmin ? [ADMIN_ROW] : [])].map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    `flex h-11 items-center gap-3 rounded-[12px] px-2.5 text-[15px] font-medium transition-colors ${
                      isActive ? 'bg-surface/80 text-ink-950' : 'text-ink-900 hover:bg-surface/50'
                    }`
                  }
                >
                  <Icon size={19} strokeWidth={1.6} className="shrink-0" />
                  {t(label)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-4 flex items-center justify-between gap-2 px-2.5 text-[15px] font-medium text-ink-700">
          {t('Language')} <LangSwitch />
        </div>
        <div role="radiogroup" aria-label={t('Appearance')} className="mt-2 grid grid-cols-3 gap-1 rounded-[12px] bg-ink-100/70 p-1">
          {THEMES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={pref === value}
              onClick={(e) => setPref(value, e.currentTarget)}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-[8px] text-[13px] font-medium ${
                pref === value ? 'bg-surface text-ink-950 shadow-[0_1px_3px_rgb(0_0_0/0.15)]' : 'text-ink-500'
              }`}
            >
              <Icon size={15} strokeWidth={1.75} />
              {t(label)}
            </button>
          ))}
        </div>
      </aside>
    </div>,
    document.body,
  )
}
