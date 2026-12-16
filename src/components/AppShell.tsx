import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { createPortal } from 'react-dom'
import { Bell, Building2, Clock3, Dices, Menu, Plus, Route, ScanLine, Search } from 'lucide-react'
import { LogoAssemble } from './LogoAssemble'
import { PermissionsSheet } from './PermissionsSheet'
import { StreakChip } from './StreakCard'
import { Backdrop } from './Backdrop'
import { AiLauncher, Assistant } from './Assistant'
import { BellLink } from './BellLink'
import { CommunitySwitcher, POP_BLUR } from './CommunitySwitcher'
import { SideDrawer } from './SideDrawer'
import { SectionTabs } from './SectionTabs'
import { ADMIN_GROUP, MAIN_ROWS, MORE_GROUPS, TO_LET, TO_LET_ROW, tabFor } from './navItems'
import { ActiveProvider } from '../hooks/useActive'
import { useSession } from '../hooks/useSession'
import { checkInToday } from '../lib/games'
import { useCompactOnScroll } from '../hooks/useCompactOnScroll'
import { useViewportHeight } from '../hooks/useViewportHeight'
import { initials } from '../lib/format'
import { avatarUrl } from '../lib/avatars'

// Layout for signed-in screens.
// Phones (under 768px, 375–414px wide): page on top, fixed bottom navigation.
// Tablets and laptops (768px and up): a side navigation column and a wider content area.
// Phones: floating rounded glass bars on top and at the bottom (the bottom one gets smaller while you
// scroll down); laptops: the glass sidebar. All over a still version of the welcome page's backdrop.
export function AppShell() {
  // +2 game points for the first visit of the day (asked once a day per browser, see src/lib/games.ts)
  const me = useSession().session?.user.id
  // keyboard-aware screen height for every page (see the hook)
  useViewportHeight()
  // an open tour chat fills the phone screen like Messenger: no top or bottom bar
  const inChat = /^\/tours\/[0-9a-f-]{36}$/.test(useLocation().pathname)
  // the phone's slide-in side bar (opened by the profile photo up top or "More" at the bottom)
  const [menu, setMenu] = useState(false)
  useEffect(() => {
    if (!me) return
    void checkInToday(me)
    // also when coming back to an app left open past midnight (asked at most once a day anyway)
    const back = () => document.visibilityState === 'visible' && void checkInToday(me)
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [me])
  return (
    // ActiveProvider loads "Active now" once for the top bar, the sidebar and Home
    <ActiveProvider>
      <div className="relative min-h-dvh md:flex">
        <Backdrop live={false} />
        <SideNav />
        {!inChat && <TopBar onMenu={() => setMenu(true)} />}
        <main
          className={`ai-bounce-me mx-auto w-full md:flex-1 md:pb-0 ${
            inChat ? 'md:mx-0 md:max-w-none' : 'max-w-[480px] pb-[calc(92px+env(safe-area-inset-bottom))] sm:max-w-[640px] md:max-w-[1180px]' // on a big screen the content stops growing and sits in the middle
          }`}
        >
          <SectionTabs />
          <Outlet />
        </main>
        {!inChat && <BottomNav />}
        {menu && <SideDrawer onClose={() => setMenu(false)} />}
        <Assistant />
        {/* once after sign-in: notifications, location, microphone, camera */}
        <PermissionsSheet />
      </div>
    </ActiveProvider>
  )
}

// Phones: a slim floating glass bar on top: your photo (opens the side bar), the community switcher,
// notifications and Haatmilao AI. (Quick scan lives in Help; the streak is on Home and in the side bar.)
function TopBar({ onMenu }: { onMenu: () => void }) {
  const profile = useSession().profile
  const photo = avatarUrl(profile?.avatar)
  return (
    <header className="ai-bounce-me sticky top-0 z-[900] px-3 pt-[calc(8px+env(safe-area-inset-top))] md:hidden">
      <div className="glass mx-auto flex h-12 max-w-[456px] items-center gap-1 rounded-[18px] pl-1.5 pr-3">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open menu"
          className="relative flex size-10 shrink-0 items-center justify-center rounded-full"
        >
          {photo ? (
            <img src={photo} alt="" className="size-8 rounded-full object-cover" />
          ) : (
            <span className="flex size-8 items-center justify-center rounded-full bg-accent-tint text-[12px] font-semibold text-accent-strong">
              {initials(profile?.full_name ?? '') || <Menu size={16} />}
            </span>
          )}
        </button>
        <CommunitySwitcher className="flex-1" />
        <div className="flex shrink-0 items-center gap-1.5">
          <Link to="/people" aria-label="Search for people" className="grid size-9 place-items-center rounded-full text-ink-900"><Search size={18} aria-hidden /></Link>
          <BellLink />
          <AiLauncher compact />
        </div>
      </div>
    </header>
  )
}

// Phones: a floating rounded glass bar at the bottom with six buttons: Home, Help (asking and helping),
// Games, Tours, Jobs and More (a small pop-up). The selected tab turns green and its icon fills in.
// While you scroll down it shrinks (narrower, shorter, no labels) and grows back when you scroll up or stop.
function BottomNav() {
  const compact = useCompactOnScroll()
  const [more, setMore] = useState(false)
  const where = useLocation().pathname
  useEffect(() => setMore(false), [where])
  const current = tabFor(useLocation().pathname)
  // where the glass blob sits: the open section; To-let and the open More pop-up are under "More"
  const at = more || current === TO_LET ? MAIN_ROWS.length : MAIN_ROWS.findIndex((r) => r.to === current)
  const item = 'flex h-full w-full flex-col items-center justify-center text-[12px] transition-colors'
  const label = (text: string) => (
    <span
      aria-hidden
      className={`overflow-hidden leading-4 transition-[opacity,max-height,margin] duration-200 motion-reduce:transition-none ${
        compact ? 'max-h-0 opacity-0' : 'mt-0.5 max-h-4 opacity-100'
      }`}
    >
      {text}
    </span>
  )
  return (
    <nav
      className={`app-bottom-nav ai-bounce-me fixed inset-x-0 bottom-[calc(10px+env(safe-area-inset-bottom))] z-[1000] mx-auto w-[calc(100%-24px)] transition-[max-width] duration-300 ease-out motion-reduce:transition-none md:hidden ${
        compact ? 'max-w-[330px]' : 'max-w-[456px]'
      }`}
      aria-label="Main"
    >
      <ul
        className={`glass grid grid-cols-6 rounded-[22px] transition-[height] duration-300 ease-out motion-reduce:transition-none ${
          compact ? 'h-12' : 'h-16'
        }`}
      >
        {MAIN_ROWS.map(({ to, label: text, icon: Icon }) => {
          const on = current === to
          return (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/'}
                aria-label={text}
                className={`${item} ${on ? 'font-semibold text-accent-strong' : 'font-medium text-ink-700 hover:text-ink-950'}`}
              >
                <Icon size={24} strokeWidth={on ? 2 : 1.5} fill={on ? 'currentColor' : 'none'} fillOpacity={0.18} />
                {label(text)}
              </NavLink>
            </li>
          )
        })}
        <li className="relative">
          <button
            type="button"
            onClick={() => setMore((o) => !o)}
            aria-label="More"
            aria-expanded={more}
            className={`${item} font-medium text-ink-700 hover:text-ink-950`}
          >
            <Menu size={24} strokeWidth={more ? 2 : 1.5} />
            {label('More')}
          </button>
          {more && <MorePop onClose={() => setMore(false)} />}
        </li>
      </ul>
      {/* a drop of clear glass over the selected section; it slides and stretches to the next one (owner, 16 Dec) */}
      <span aria-hidden className={`nav-blob ${at < 0 ? 'opacity-0' : ''}`} style={{ transform: `translateX(${Math.max(0, at) * 100}%)` }}>
        <span key={at} />
      </span>
    </nav>
  )
}

// "More" on the phone: a small pop-up above the button with quick things to DO. The side bar (profile
// photo, top left) holds who you are and the app: profile, points, history, settings, AI. No overlap.
const MORE_QUICK = [
  { to: '/new', label: 'Ask for help', icon: Plus },
  { to: '/scan', label: 'Quick scan', icon: ScanLine },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/spare', label: 'Spare minutes', icon: Clock3 },
  { to: '/route', label: 'My way', icon: Route },
  { to: '/games/daily', label: 'Daily games', icon: Dices },
  { to: TO_LET, label: 'To-let', icon: Building2 },
]
function MorePop({ onClose }: { onClose: () => void }) {
  // drawn on the page itself (portal) so it can blur what is behind it; sits above the More button
  const btn = document.querySelector('[aria-label="More"]')?.getBoundingClientRect()
  // tap anywhere else closes it (no full-screen overlay: the glass bar would trap it)
  useEffect(() => {
    const away = (e: PointerEvent) =>
      !(e.target as Element).closest('.more-pop, [aria-label="More"]') && onClose()
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [onClose])
  const row = 'flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-[14px] font-medium text-ink-900 hover:bg-ink-100/70'
  return createPortal(
    <>
      <div
        role="menu"
        style={{ ...POP_BLUR, bottom: window.innerHeight - (btn?.top ?? 80) + 12, right: Math.max(8, window.innerWidth - (btn?.right ?? window.innerWidth - 8)) }}
        className="more-pop glass-strong fixed z-[1002] w-48 rounded-[16px] p-1.5"
      >
        {MORE_QUICK.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} role="menuitem" className={row}>
            <Icon size={18} strokeWidth={1.6} className="text-ink-500" />
            {label}
          </NavLink>
        ))}
      </div>
    </>,
    document.body,
  )
}

// Tablet/laptop navigation, slim and grouped like the macOS Finder sidebar (same rows as the phone's
// bottom bar and side bar, see navItems.ts), with Haatmilao AI at the bottom.
function SideNav() {
  const { isAppAdmin } = useSession()
  const groups = [
    { rows: [...MAIN_ROWS, TO_LET_ROW] },
    ...MORE_GROUPS,
    ...(isAppAdmin ? [ADMIN_GROUP] : []),
  ]
  return (
    <aside className="ai-bounce-me glass sticky top-3 m-3 mr-0 hidden h-[calc(100dvh-24px)] w-[208px] shrink-0 flex-col rounded-[20px] px-2.5 py-4 md:flex lg:w-[220px]">
      <div className="flex items-center px-2">
        <LogoAssemble size={26} inline />
        <StreakChip className="ml-auto" />
      </div>
      <CommunitySwitcher className="mt-3" />
      <nav className="no-scrollbar mt-1 min-h-0 flex-1 overflow-y-auto" aria-label="Main">
        {groups.map((group, i) => (
          <div key={i} className="mt-3">
            {'title' in group && group.title && (
              <p className="mb-1 px-2.5 text-[12px] font-semibold text-ink-500">{group.title}</p>
            )}
            <ul className="space-y-0.5">
              {group.rows.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === '/'}
                    className={({ isActive }) =>
                      `flex h-8 items-center gap-2.5 rounded-[10px] px-2.5 text-[13px] font-medium transition-colors ${
                        isActive
                          ? 'bg-surface/80 text-ink-950 shadow-[inset_0_1px_0_white,0_1px_3px_rgb(27_26_23/0.1)]'
                          : 'text-ink-700 hover:bg-surface/50 hover:text-ink-950'
                      }`
                    }
                  >
                    <Icon size={16} strokeWidth={1.6} className="shrink-0" />
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {/* Haatmilao AI sits at the bottom of the sidebar on tablets and laptops */}
      <div className="pt-3">
        <AiLauncher />
      </div>
    </aside>
  )
}
