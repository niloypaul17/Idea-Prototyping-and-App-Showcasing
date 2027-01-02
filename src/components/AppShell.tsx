import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Menu } from 'lucide-react'
import { LogoAssemble } from './LogoAssemble'
import { PermissionsSheet } from './PermissionsSheet'
import { StreakChip } from './StreakCard'
import { Backdrop } from './Backdrop'
import { ErrorBoundary } from './ErrorBoundary'
import { AiLauncher, Assistant } from './Assistant'
import { BellLink } from './BellLink'
import { ChatWatch } from './ChatWatch'
import { PostingBar } from './feed/PostingBar'
import { CommunitySwitcher } from './CommunitySwitcher'
import { CreateMenu } from './CreateMenu'
import { LangSwitch, ThemeButton } from './LangSwitch'
import { SearchBox, SearchButton } from './SearchBox'
import { Avatar, PageLoading, Unread } from './ui'
import { SideDrawer } from './SideDrawer'
import { TripRunning } from './tour/TripRunning'
import { SectionTabs } from './SectionTabs'
import { ADMIN_ROW, BAR_ROWS, SIDE_GROUPS, tabFor, type NavRow } from './navItems'
import { ActiveProvider } from '../hooks/useActive'
import { useSession } from '../hooks/useSession'
import { checkInToday } from '../lib/games'
import { keepDevice } from '../lib/push'
import { refreshHome } from './PullRefresh'
import { afterFrame, useGlassSwipe } from '../hooks/useGlassSwipe'
import { useMedia } from '../hooks/useMedia'
import { useViewportHeight } from '../hooks/useViewportHeight'
import { useUnreadChats } from '../lib/chats'
import { useElastic } from '../lib/elastic'
import { t } from '../lib/i18n'

// Layout for signed-in screens.
// Phones (under 768px, 375–414px wide): page on top, fixed bottom navigation.
// Tablets and laptops (768px and up): a side navigation column and a wider content area.
// Phones: floating rounded glass bars on top and at the bottom; laptops: the glass sidebar. All over a still version of the welcome page's backdrop.
export function AppShell() {
  const wide = useMedia('(min-width: 768px)')
  // +2 game points for the first visit of the day (asked once a day per browser, see src/lib/games.ts)
  const me = useSession().session?.user.id
  // keyboard-aware screen height for every page (see the hook)
  useViewportHeight()
  // an open tour chat fills the phone screen like Messenger: no top or bottom bar
  const { pathname } = useLocation()
  const inChat = /^\/(events|messages)\/[0-9a-f-]{36}$/.test(pathname)
  // pulled past its ends the page gives a little; the bars are outside of it and stand still
  const page = useRef<HTMLDivElement>(null)
  useElastic(page, !inChat)
  // the phone's slide-in side bar (opened by the three bars up top)
  const [menu, setMenu] = useState(false)
  useEffect(() => {
    if (!me) return
    void checkInToday(me)
    void keepDevice(me).catch(() => undefined)
    // also when coming back to an app left open past midnight (asked at most once a day anyway)
    const back = () => document.visibilityState === 'visible' && void checkInToday(me)
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [me])
  return (
    // ActiveProvider loads "Active now" once for the top bar, the sidebar and Home
    <ActiveProvider>
      <div className="relative min-h-dvh md:flex">
        <a href="#main" className="skip-link" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>{t('Skip to the page')}</a>
        {pathname === '/' && <Backdrop live={false} />} {/* the light behind the glass: only on Home */}
        {wide && <SideNav />}
        {!inChat && <TopBar onMenu={() => setMenu(true)} />}
        <main
          id="main"
          tabIndex={-1}
          className={`mx-auto w-full md:min-w-0 md:flex-1 md:pb-0 ${
            inChat ? 'md:mx-0 md:max-w-none' : 'max-w-[480px] pt-[calc(56px+env(safe-area-inset-top))] md:pt-0 pb-[calc(92px+env(safe-area-inset-bottom))] sm:max-w-[640px] md:max-w-none md:overflow-x-clip' // tablets and PCs use the whole width beside the side bar
          }`}
        >
          {wide && !inChat && <DeskBar />}
          <SectionTabs />
          {/* a page that is still being downloaded: the bars stay */}
          <div ref={page}>
            <Offline />
            <ErrorBoundary part={pathname}>
              <Suspense fallback={<PageLoading />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
        {!inChat && <BottomNav />}
        {menu && <SideDrawer onClose={() => setMenu(false)} />}
        <Assistant />
        <ChatWatch />
        <PostingBar />
        <TripRunning />
        {/* once, after the first useful action: notifications, location, microphone, camera */}
        <PermissionsSheet />
      </div>
    </ActiveProvider>
  )
}

function Offline() {
  const on = useSyncExternalStore((f) => (window.addEventListener('online', f), window.addEventListener('offline', f), () => (window.removeEventListener('online', f), window.removeEventListener('offline', f))), () => navigator.onLine)
  return <div role="status">{!on && <p className="px-4 pt-4 text-sm text-ink-700 md:px-6">{t('You are offline. What you see may be old.')}</p>}</div>
}

// Tablets and laptops: search, language, light or dark, and the bell, at the top right of every page
function DeskBar() {
  return (
    <div className="desk-bar">
      <SearchBox className="min-w-0 max-w-[340px] flex-1" />
      <LangSwitch />
      <ThemeButton />
      <BellLink />
    </div>
  )
}

// Phones: a slim floating glass bar on top: the side bar, the community switcher, search, notifications and Haatmilao AI.
// Fixed, not sticky: a sticky bar moves with the page when it bounces at its ends (owner, 25 Dec).
function TopBar({ onMenu }: { onMenu: () => void }) {
  return (
    <header className="fixed inset-x-0 top-0 z-[900] px-4 pt-[calc(8px+env(safe-area-inset-top))] md:hidden">
      <div className="glass mx-auto flex h-12 max-w-[456px] items-center gap-1 rounded-2xl pl-1 pr-2 min-[400px]:pr-4">
        <button type="button" onClick={onMenu} aria-label={t('Open menu')} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-900">
          <Menu size={22} strokeWidth={1.9} aria-hidden />
        </button>
        <CommunitySwitcher className="flex-1" />
        <div className="flex shrink-0 items-center gap-1">
          <SearchButton />
          <BellLink />
          <AiLauncher compact />
        </div>
      </div>
    </header>
  )
}

// Phones: a floating rounded glass bar at the bottom: Home, Messages, Help, Games, Events and my own profile (BAR_ROWS).
// The selected tab turns green and its icon fills in. Icons only (owner, 24 Dec); the words are there for screen readers.
function BottomNav() {
  const where = useLocation().pathname
  const profile = useSession().profile
  const unread = useUnreadChats(where)
  const go = useNavigate()
  const [next, setNext] = useState<{ i: number; from: string } | null>(null) // chosen: the glass goes there at once, also when the page still loads
  const open = (i: number) => {
    setNext({ i, from: where })
    afterFrame(() => void go(BAR_ROWS[i].to))
  }
  const rest = next?.from === where ? next.i : BAR_ROWS.findIndex((r) => r.to === tabFor(where)) // where the glass stands
  const { glass, over, bar } = useGlassSwipe(BAR_ROWS.length, rest, (i) => BAR_ROWS[i].to !== tabFor(where) && open(i))
  const at = over ?? rest // the section under the glass
  return (
    <nav
      className="app-bottom-nav fixed inset-x-0 bottom-[calc(10px+env(safe-area-inset-bottom))] z-[1000] mx-auto w-[calc(100%-24px)] max-w-[380px] md:hidden"
      aria-label={t('Main')}
      {...bar}
    >
      <ul className="glass grid h-14 grid-cols-6 rounded-3xl">
        {BAR_ROWS.map(({ to, label: text, icon: Icon }, i) => {
          const on = i === at
          const news = to === '/messages' ? unread : 0
          return (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/'}
                draggable={false}
                onClick={(e) => {
                  if (to === where) return void (to === '/' && refreshHome())
                  if (e.ctrlKey || e.metaKey || e.shiftKey) return // a new tab
                  e.preventDefault()
                  open(i)
                }}
                aria-label={news ? t('Messages, {unread} new', { unread: news }) : t(text)}
                className={`flex h-full w-full items-center justify-center transition-colors ${on ? 'text-accent-strong' : 'text-ink-700 hover:text-ink-950'}`}
              >
                {to === '/me' ? (
                  <span className={`flex rounded-full ${on ? 'ring-2 ring-accent-strong' : 'ring-1 ring-ink-500/50'}`}><Avatar name={profile?.full_name ?? ''} photo={profile?.avatar} size={28} /></span>
                ) : (
                  <span className="relative flex">
                    <Icon size={26} strokeWidth={on ? 2 : 1.7} fill={on ? 'currentColor' : 'none'} fillOpacity={0.18} aria-hidden />
                    <Unread n={news} className="-right-1.5 -top-1.5" />
                  </span>
                )}
              </NavLink>
            </li>
          )
        })}
      </ul>
      {/* a drop of clear glass over the selected section; it slides and stretches to the next one (owner, 16 Dec) and follows a finger (29 Dec) */}
      <span ref={glass} aria-hidden className={`nav-blob ${over === null ? '' : 'is-held'} ${at < 0 ? 'opacity-0' : ''}`}>
        <span key={over === null ? at : 'held'} />
      </span>
    </nav>
  )
}

// Tablet/laptop navigation, slim and grouped like the macOS Finder sidebar (SIDE_GROUPS in navItems.ts): Home, Messages
// and my profile first (owner, 25 Dec), with Haatmilao AI at the bottom.
function SideNav() {
  const { isAppAdmin, profile } = useSession()
  const where = useLocation().pathname
  const unread = useUnreadChats(where)
  return (
    <aside className="glass sticky top-3 m-4 mr-0 hidden h-[calc(100dvh-24px)] w-[216px] shrink-0 flex-col rounded-3xl px-2 py-4 md:flex lg:w-[236px]">
      <div className="flex items-center px-2">
        <LogoAssemble size={26} inline />
        <StreakChip className="ml-auto" />
      </div>
      <CommunitySwitcher className="mt-4" />
      <div className="mt-2 px-1">
        <CreateMenu />
      </div>
      <nav className="no-scrollbar mt-1 min-h-0 flex-1 overflow-y-auto" aria-label={t('Main')}>
        {SIDE_GROUPS.map((group, i) => (
          <div key={i} className={i ? 'mt-4' : 'mt-2'}>
            {group.title && (
              <p className="mb-1 px-2 text-xs font-semibold text-ink-500">{t(group.title)}</p>
            )}
            <ul className="space-y-1">
              {[...group.rows, ...(isAppAdmin && i === SIDE_GROUPS.length - 1 ? [ADMIN_ROW] : [])].map(({ to, label, icon: Icon, sec }: NavRow) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === '/'}
                    onClick={() => to === where && to === '/' && refreshHome()}
                    className={({ isActive }) =>
                      `flex h-10 [@media(max-height:820px)]:h-9 items-center gap-2 rounded-xl px-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-surface/80 text-ink-950 shadow-[inset_0_1px_0_white,0_1px_3px_rgb(27_26_23/0.1)]'
                          : 'text-ink-700 hover:bg-surface/50 hover:text-ink-950'
                      }`
                    }
                  >
                    {to === '/me' ? <Avatar name={profile?.full_name ?? ''} photo={profile?.avatar} size={28} /> : <NavIcon icon={Icon} sec={sec} />}
                    <span className="min-w-0 truncate">{to === '/me' ? (profile?.full_name || t(label)) : t(label)}</span>
                    {to === '/messages' && unread > 0 && (
                      <span className="relative ml-auto size-5 shrink-0"><Unread n={unread} className="right-0.5 top-0.5" /><span className="sr-only">{t('{n} new', { n: unread })}</span></span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {/* Haatmilao AI sits at the bottom of the sidebar on tablets and laptops */}
      <div className="pt-4">
        <AiLauncher />
      </div>
    </aside>
  )
}

/** A menu row's icon: on the colour of its section, or plain for rows without one. */
export function NavIcon({ icon: Icon, sec }: Pick<NavRow, 'icon' | 'sec'>) {
  return (
    <span className={`nav-icon ${sec ?? ''}`} data-plain={sec ? undefined : ''}>
      <Icon size={17} strokeWidth={1.9} aria-hidden />
    </span>
  )
}
