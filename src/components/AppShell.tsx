import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Menu, Plus } from 'lucide-react'
import { LogoAssemble } from './LogoAssemble'
import { PermissionsSheet } from './PermissionsSheet'
import { StreakChip } from './StreakCard'
import { Backdrop } from './Backdrop'
import { AiLauncher, Assistant } from './Assistant'
import { NowIcons, NowRows } from './NowButtons'
import { CommunitySwitcher } from './CommunitySwitcher'
import { SideDrawer } from './SideDrawer'
import { SectionTabs } from './SectionTabs'
import { ADMIN_GROUP, MAIN_ROWS, MORE_GROUPS, tabFor } from './navItems'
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
          className={`ai-bounce-me mx-auto w-full md:mx-0 md:max-w-none md:flex-1 md:pb-0 ${
            inChat ? '' : 'max-w-[480px] pb-[calc(92px+env(safe-area-inset-bottom))] sm:max-w-[640px]'
          }`}
        >
          <SectionTabs />
          <Outlet />
        </main>
        {!inChat && <BottomNav onMore={() => setMenu(true)} />}
        {menu && <SideDrawer onClose={() => setMenu(false)} />}
        <Assistant />
        {/* once after sign-in: notifications, location, microphone, camera */}
        <PermissionsSheet />
      </div>
    </ActiveProvider>
  )
}

// Phones: a slim floating glass bar on top: your photo (opens the side bar), the community switcher,
// Active now and Haatmilao AI. (Quick scan lives in Help; the streak is on Home and in the side bar.)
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
          <NowIcons />
          <AiLauncher compact />
        </div>
      </div>
    </header>
  )
}

// Phones: a floating rounded glass bar at the bottom with six buttons: Home, Help (asking and helping),
// Games, Tours, Jobs and More (opens the side bar). The selected tab turns green and its icon fills in.
// While you scroll down it shrinks (narrower, shorter, no labels) and grows back when you scroll up or stop.
function BottomNav({ onMore }: { onMore: () => void }) {
  const compact = useCompactOnScroll()
  const current = tabFor(useLocation().pathname)
  const item = 'flex h-full w-full flex-col items-center justify-center text-[11px] transition-colors'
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
                className={`${item} ${on ? 'font-semibold text-accent-strong' : 'font-medium text-ink-500 hover:text-ink-900'}`}
              >
                <Icon size={24} strokeWidth={on ? 2 : 1.5} fill={on ? 'currentColor' : 'none'} fillOpacity={0.18} />
                {label(text)}
              </NavLink>
            </li>
          )
        })}
        <li>
          <button type="button" onClick={onMore} aria-label="More" className={`${item} font-medium text-ink-500 hover:text-ink-900`}>
            <Menu size={24} strokeWidth={1.5} />
            {label('More')}
          </button>
        </li>
      </ul>
    </nav>
  )
}

// Tablet/laptop navigation, slim and grouped like the macOS Finder sidebar (same rows as the phone's
// bottom bar and side bar, see navItems.ts), with Haatmilao AI at the bottom.
function SideNav() {
  const onHome = useLocation().pathname === '/'
  const { isAppAdmin } = useSession()
  const groups = [
    { rows: MAIN_ROWS },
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
      <NavLink to="/new" className="btn-primary mt-3 h-9 rounded-[10px] text-[13px]">
        <Plus size={16} strokeWidth={1.75} />
        Ask for help
      </NavLink>
      {/* Active now + Quick scan, right under Ask. Hidden on Home (Home has them as big buttons);
          on every other screen they slide open (.now-reveal in index.css) */}
      <div className="now-reveal" data-open={!onHome} inert={onHome}>
        <div className="min-h-0 overflow-hidden">
          <div className="pt-3">
            <NowRows />
          </div>
        </div>
      </div>
      <nav className="no-scrollbar mt-1 min-h-0 flex-1 overflow-y-auto" aria-label="Main">
        {groups.map((group, i) => (
          <div key={i} className="mt-3">
            {'title' in group && group.title && (
              <p className="mb-1 px-2.5 text-[11px] font-semibold text-ink-500">{group.title}</p>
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
