import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import {
  BriefcaseBusiness,
  Gamepad2,
  History,
  Info,
  Timer,
  House,
  Map,
  Mountain,
  Plus,
  Route,
  Settings as SettingsIcon,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react'
import { LogoAssemble } from './LogoAssemble'
import { PermissionsSheet } from './PermissionsSheet'
import { StreakChip } from './StreakCard'
import { Backdrop } from './Backdrop'
import { AiLauncher, Assistant } from './Assistant'
import { NowIcons, NowRows } from './NowButtons'
import { ActiveProvider } from '../hooks/useActive'
import { useSession } from '../hooks/useSession'
import { checkInToday } from '../lib/games'
import { useCompactOnScroll } from '../hooks/useCompactOnScroll'
import { useViewportHeight } from '../hooks/useViewportHeight'
import { initials } from '../lib/format'
import { avatarUrl } from '../lib/avatars'

// Phone tabs. `fill`: the icon fills in when its tab is selected (outline otherwise), like Instagram;
// icons made of open lines (Route) get a bolder stroke instead.
const tabs = [
  { to: '/', label: 'Home', icon: House, fill: true },
  { to: '/nearby', label: 'Nearby', icon: Map, fill: true },
  { to: '/new', label: 'Ask', icon: Plus, primary: true },
  { to: '/route', label: 'My way', icon: Route, fill: false },
  { to: '/me', label: 'Profile', icon: User, profile: true },
]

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
        {!inChat && <TopBar />}
        <main
          className={`ai-bounce-me mx-auto w-full md:mx-0 md:max-w-none md:flex-1 md:pb-0 ${
            inChat ? '' : 'max-w-[480px] pb-[calc(92px+env(safe-area-inset-bottom))] sm:max-w-[640px]'
          }`}
        >
          <Outlet />
        </main>
        {!inChat && <BottomNav />}
        <Assistant />
        {/* once after sign-in: notifications, location, microphone, camera */}
        <PermissionsSheet />
      </div>
    </ActiveProvider>
  )
}

// Phones: a slim floating glass bar on top with three things: the animated logo, Active now and
// Haatmilao AI. (Quick scan lives in Ask; the streak is on Home.)
function TopBar() {
  return (
    <header className="ai-bounce-me sticky top-0 z-[900] px-3 pt-[calc(8px+env(safe-area-inset-top))] md:hidden">
      <div className="glass mx-auto flex h-12 max-w-[456px] items-center rounded-[18px] px-3">
        <LogoAssemble size={26} inline />
        <div className="ml-auto flex items-center gap-1.5">
          <NowIcons />
          <AiLauncher compact />
        </div>
      </div>
    </header>
  )
}

// Phones: a floating rounded glass bar at the bottom. Icon + short label; the selected tab turns green
// and its icon fills in; Profile shows your photo (or initials); Ask is the dark square. While you scroll down it
// shrinks (narrower, shorter, no labels) and it grows back when you scroll up or stop.
function BottomNav() {
  const compact = useCompactOnScroll()
  const me = useSession().profile
  const name = me?.full_name ?? ''
  const photo = avatarUrl(me?.avatar)
  return (
    <nav
      className={`app-bottom-nav ai-bounce-me fixed inset-x-0 bottom-[calc(10px+env(safe-area-inset-bottom))] z-[1000] mx-auto w-[calc(100%-24px)] transition-[max-width] duration-300 ease-out motion-reduce:transition-none md:hidden ${
        compact ? 'max-w-[300px]' : 'max-w-[456px]'
      }`}
      aria-label="Main"
    >
      <ul
        className={`glass grid grid-cols-5 rounded-[22px] transition-[height] duration-300 ease-out motion-reduce:transition-none ${
          compact ? 'h-12' : 'h-16'
        }`}
      >
        {tabs.map(({ to, label, icon: Icon, primary, fill, profile }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={to === '/'}
              aria-label={label}
              className={({ isActive }) =>
                `flex h-full flex-col items-center justify-center text-[11px] transition-colors ${
                  isActive ? 'font-semibold text-accent-strong' : 'font-medium text-ink-500 hover:text-ink-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {primary ? (
                    <span className="btn-primary h-8 w-11 rounded-[10px] p-0">
                      <Icon size={18} strokeWidth={2} />
                    </span>
                  ) : profile && photo ? (
                    <img
                      src={photo}
                      alt=""
                      className={`size-6 rounded-full object-cover ${isActive ? 'ring-2 ring-accent' : ''}`}
                    />
                  ) : profile ? (
                    <span
                      className={`flex size-6 items-center justify-center rounded-full text-[10px] font-semibold ${
                        isActive ? 'bg-accent text-white' : 'bg-ink-100 text-ink-700'
                      }`}
                      aria-hidden
                    >
                      {initials(name) || <Icon size={14} strokeWidth={1.75} />}
                    </span>
                  ) : (
                    <Icon
                      size={24}
                      strokeWidth={isActive && !fill ? 2.25 : 1.5}
                      fill={isActive && fill ? 'currentColor' : 'none'}
                      fillOpacity={0.18}
                    />
                  )}
                  {/* the label folds away while the bar is small */}
                  <span
                    aria-hidden
                    className={`overflow-hidden leading-4 transition-[opacity,max-height,margin] duration-200 motion-reduce:transition-none ${
                      compact ? 'max-h-0 opacity-0' : 'mt-0.5 max-h-4 opacity-100'
                    }`}
                  >
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

// Tablet/laptop navigation, slim and grouped like the macOS Finder sidebar:
//   Ask for help · Home, Nearby, My way (every day) · Explore · You · then Settings and About,
//   with Haatmilao AI at the bottom. Ordered from what people use most to what they open least.
const SIDE_GROUPS: { title?: string; rows: { to: string; label: string; icon: typeof House }[] }[] =
  [
    {
      rows: [
        { to: '/', label: 'Home', icon: House },
        { to: '/nearby', label: 'Nearby', icon: Map },
        { to: '/route', label: 'My way', icon: Route },
      ],
    },
    {
      title: 'Explore',
      rows: [
        { to: '/games', label: 'Games', icon: Gamepad2 },
        { to: '/tours', label: 'Tours', icon: Mountain },
        { to: '/spare', label: 'Spare minutes', icon: Timer },
        { to: '/opportunities', label: 'Opportunities', icon: BriefcaseBusiness },
      ],
    },
    {
      title: 'You',
      rows: [
        { to: '/wallet', label: 'Credits', icon: Wallet },
        { to: '/history', label: 'History', icon: History },
        { to: '/me', label: 'Profile', icon: User },
      ],
    },
    {
      title: 'App',
      rows: [
        { to: '/settings', label: 'Settings', icon: SettingsIcon },
        { to: '/about', label: 'About & impact', icon: Info },
      ],
    },
  ]

// only for Haatmilao's main admins (the database decides who they are)
const ADMIN_GROUP = { title: 'Admin', rows: [{ to: '/admin', label: 'Admin panel', icon: ShieldCheck }] }

function SideNav() {
  const onHome = useLocation().pathname === '/'
  const { isAppAdmin } = useSession()
  const groups = isAppAdmin ? [...SIDE_GROUPS, ADMIN_GROUP] : SIDE_GROUPS
  return (
    <aside className="ai-bounce-me glass sticky top-3 m-3 mr-0 hidden h-[calc(100dvh-24px)] w-[208px] shrink-0 flex-col rounded-[20px] px-2.5 py-4 md:flex lg:w-[220px]">
      <div className="flex items-center px-2">
        <LogoAssemble size={26} inline />
        <StreakChip className="ml-auto" />
      </div>
      <NavLink to="/new" className="btn-primary mt-5 h-9 rounded-[10px] text-[13px]">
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
            {group.title && (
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
