import { NavLink, Outlet } from 'react-router'
import {
  BriefcaseBusiness,
  History,
  Info,
  Timer,
  House,
  Map,
  Mountain,
  Plus,
  Route,
  User,
  Wallet,
} from 'lucide-react'
import { LogoAssemble } from './LogoAssemble'
import { Backdrop } from './Backdrop'
import { StreakChip } from './StreakCard'
import { AiLauncher, Assistant } from './Assistant'

const tabs = [
  { to: '/', label: 'Home', icon: House },
  { to: '/nearby', label: 'Nearby', icon: Map },
  { to: '/new', label: 'Ask', icon: Plus, primary: true },
  { to: '/route', label: 'My way', icon: Route },
  { to: '/me', label: 'Me', icon: User },
]

// Layout for signed-in screens.
// Phones (under 768px, the competition's 375–414px range): page on top, fixed bottom navigation.
// Tablets and laptops (768px and up): a side navigation column and a wider content area.
// Both bars are floating liquid-glass panels over a still version of the welcome page's backdrop.
export function AppShell() {
  return (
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
  )
}

// Phones: a slim glass bar on top with the animated logo (the handshake plays here too).
function TopBar() {
  return (
    <header className="ai-bounce-me sticky top-0 z-[900] px-3 pt-[calc(8px+env(safe-area-inset-top))] md:hidden">
      <div className="glass mx-auto flex h-12 max-w-[456px] items-center rounded-[18px] px-3">
        <LogoAssemble size={26} inline />
        <div className="ml-auto flex items-center gap-1.5">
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
                <span className="btn-primary size-10 rounded-[12px] p-0">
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

// Tablet/laptop navigation: logo, the main action, then the sections in one column.
function SideNav() {
  const rows = [
    ...tabs.filter((t) => !t.primary),
    { to: '/tours', label: 'Tours', icon: Mountain },
    { to: '/wallet', label: 'Credits', icon: Wallet },
    { to: '/spare', label: 'Spare minutes', icon: Timer },
    { to: '/opportunities', label: 'Opportunities', icon: BriefcaseBusiness },
    { to: '/history', label: 'History', icon: History },
    { to: '/about', label: 'About & impact', icon: Info },
  ]
  return (
    <aside className="ai-bounce-me glass sticky top-3 m-3 mr-0 hidden h-[calc(100dvh-24px)] w-60 shrink-0 flex-col rounded-[22px] px-3 py-5 md:flex lg:w-64">
      <div className="flex items-center px-2">
        <LogoAssemble size={30} inline />
        <StreakChip className="ml-auto" />
      </div>
      <NavLink to="/new" className="btn-primary mt-6 h-11">
        <Plus size={18} strokeWidth={1.75} />
        Ask for help
      </NavLink>
      <nav className="mt-6" aria-label="Main">
        <ul className="space-y-1">
          {rows.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-surface/80 text-ink-950 shadow-[inset_0_1px_0_white,0_1px_3px_rgb(27_26_23/0.1)]'
                      : 'text-ink-700 hover:bg-surface/50 hover:text-ink-950'
                  }`
                }
              >
                <Icon size={18} strokeWidth={1.5} className="shrink-0" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {/* Haatmilao AI sits at the bottom of the sidebar on tablets and laptops */}
      <div className="mt-auto space-y-3">
        <AiLauncher />
        <p className="px-3 text-xs leading-5 text-ink-500">Help from people already on your way</p>
      </div>
    </aside>
  )
}
