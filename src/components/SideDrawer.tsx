import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useLocation } from 'react-router'
import { Monitor, Moon, Sun, X } from 'lucide-react'
import { AiGlyph } from './NowGlyphs'
import { openAssistant } from './Assistant'
import { LogoAssemble } from './LogoAssemble'
import { CommunitySwitcher } from './CommunitySwitcher'
import { CreateMenu } from './CreateMenu'
import { LangSwitch } from './LangSwitch'
import { StreakChip } from './StreakCard'
import { ADMIN_GROUP, MORE_GROUPS } from './navItems'
import { useSession } from '../hooks/useSession'
import { useTheme, type ThemePref } from '../lib/theme'
import { avatarUrl } from '../lib/avatars'
import { initials } from '../lib/format'
import './drawer.css'
import { t } from '../lib/i18n'

const CLOSE_MS = 260 // matches drawer-out in drawer.css
const THEMES: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'Auto', icon: Monitor },
]

// Phone side bar: slides in from the left. Opened by the profile photo in the top bar or "More" in the
// bottom bar. Closes with ✕, Escape, a tap outside, a swipe left, or by choosing a screen.
export function SideDrawer({ onClose }: { onClose: () => void }) {
  const [closing, setClosing] = useState(false)
  const { profile, isAppAdmin } = useSession()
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

  const name = profile?.full_name ?? ''
  const photo = avatarUrl(profile?.avatar)
  const groups = isAppAdmin ? [...MORE_GROUPS, ADMIN_GROUP] : MORE_GROUPS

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

        <NavLink to="/me" className="mt-4 flex items-center gap-3 rounded-[14px] p-2 hover:bg-surface/50">
          {photo ? (
            <img src={photo} alt="" className="size-12 rounded-full object-cover" />
          ) : (
            <span className="flex size-12 items-center justify-center rounded-full bg-accent-tint text-base font-semibold text-accent-strong">
              {initials(name) || '?'}
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold text-ink-950">{name || t('Your profile')}</span>
            <span className="block text-[13px] text-ink-500">{t('View profile')}</span>
          </span>
        </NavLink>

        <div className="mt-2">
          <p className="px-2.5 text-[12px] font-semibold text-ink-500">{t('Community')}</p>
          <CommunitySwitcher />
        </div>

        <div className="mt-2">
          <CreateMenu />
        </div>

        {/* the AI panel sits under the side bar, so close the bar first, then open it */}
        <button
          type="button"
          onClick={() => {
            close()
            window.setTimeout(openAssistant, CLOSE_MS)
          }}
          className="mt-1 flex h-11 w-full items-center gap-3 rounded-[12px] px-2.5 text-[15px] font-medium text-ink-700 hover:bg-surface/50"
        >
          <span className="flex w-[19px] shrink-0 justify-center text-accent-strong"><AiGlyph size={19} /></span>
          {t('Haatmilao AI')}
        </button>

        <nav className="mt-1 flex-1" aria-label={t('More')}>
          {groups.map((g) => (
            <div key={g.title} className="mt-3">
              <p className="mb-1 px-2.5 text-[12px] font-semibold text-ink-500">{t(g.title ?? '')}</p>
              <ul className="space-y-0.5">
                {g.rows.map(({ to, label, icon: Icon }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      className={({ isActive }) =>
                        `flex h-11 items-center gap-3 rounded-[12px] px-2.5 text-[15px] font-medium transition-colors ${
                          isActive ? 'bg-surface/80 text-ink-950' : 'text-ink-700 hover:bg-surface/50'
                        }`
                      }
                    >
                      <Icon size={19} strokeWidth={1.6} className="shrink-0" />
                      {t(label)}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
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
