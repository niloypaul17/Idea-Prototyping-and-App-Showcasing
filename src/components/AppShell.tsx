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
import { Backdrop } from './Backdrop'
import { StreakChip } from './StreakCard'
import { AiLauncher, Assistant } from './Assistant'
import { NowIcons, NowRows } from './NowButtons'
import { ActiveProvider } from '../hooks/useActive'
import { useSession } from '../hooks/useSession'
import { checkInToday } from '../lib/games'

const tabs = [
  { to: '/', label: 'Home', icon: House },
  { to: '/nearby', label: 'Nearby', icon: Map },
  { to: '/new', label: 'Ask', icon: Plus, primary: true },
  { to: '/route', label: 'My way', icon: Route },
  { to: '/me', label: 'Profile', icon: User },
]

// Layout for signed-in screens.
// Phones (under 768px, the competition's 375–414px range): page on top, fixed bottom navigation.
// Tablets and laptops (768px and up): a side navigation column and a wider content area.
// Both bars are floating liquid-glass panels over a still version of the welcome page's backdrop.
export function AppShell() {
  // +2 game points for the first visit of the day (asked once a day per browser, see src/lib/games.ts)
  const me = useSession().session?.user.id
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
        <TopBar />
        <main className="ai-bounce-me mx-auto w-full max-w-[480px] pb-[calc(92px+env(safe-area-inset-bottom))] md:mx-0 md:max-w-none md:flex-1 md:pb-0">
          <Outlet />
        </main>
        <BottomNav />
        <Assistant />
      </div>
    </ActiveProvider>
  )
}

// Phones: a slim glass bar on top with the animated logo (the handshake plays here too).
function TopBar() {
  return (
    <header className="ai-bounce-me sticky top-0 z-[900] px-3 pt-[calc(8px+env(safe-area-inset-top))] md:hidden">
      <div className="glass mx-auto flex h-12 max-w-[456px] items-center rounded-[18px] px-3">
        <LogoAssemble size={26} inline />
        <div className="ml-auto flex items-center gap-1.5">
          {/* Active now + Quick scan, one tap from every screen */}
          <NowIcons />
          <AiLauncher compact />
          <StreakChip />
        </div>
      </div>
    </header>
  )
}

function BottomNav() {
  return (
    <nav
      className="ai-bounce-me fixed inset-x-0 bottom-[calc(10px+env(safe-area-inset-bottom))] z-[1000] mx-auto w-[calc(100%-24px)] max-w-[456px] md:hidden"
      aria-label="Main"
    >
      <ul className="glass grid h-[64px] grid-cols-5 rounded-[22px]">
        {tabs.map(({ to, label, icon: Icon, primary }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-accent-strong' : 'text-ink-500 hover:text-ink-900'
                }`
              }
            >
              {primary ? (
                <span className="btn-primary size-10 rounded-[10px] p-0">
                  <Icon size={20} strokeWidth={1.75} />
                </span>
              ) : (
                <Icon size={20} strokeWidth={1.5} />
              )}
              {!primary && label}
              {primary && <span className="sr-only">{label}</span>}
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
