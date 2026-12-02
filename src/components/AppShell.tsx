import { NavLink, Outlet } from 'react-router'
import { Info, Map, Plus, Route, User, Wallet } from 'lucide-react'
import { Wordmark } from './Logo'

const tabs = [
  { to: '/', label: 'Nearby', icon: Map },
  { to: '/route', label: 'My way', icon: Route },
  { to: '/new', label: 'Ask', icon: Plus, primary: true },
  { to: '/wallet', label: 'Credits', icon: Wallet },
  { to: '/me', label: 'Me', icon: User },
]

// Layout for signed-in screens.
// Phones (under 768px, the competition's 375–414px range): page on top, fixed bottom navigation.
// Tablets and laptops (768px and up): a side navigation column and a wider content area.
export function AppShell() {
  return (
    <div className="min-h-dvh bg-paper md:flex">
      <SideNav />
      <main className="mx-auto w-full max-w-[480px] pb-[calc(76px+env(safe-area-inset-bottom))] md:mx-0 md:max-w-none md:flex-1 md:pb-0">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}

function BottomNav() {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-[1000] mx-auto w-full max-w-[480px] border-t border-ink-900/8 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      aria-label="Main"
    >
      <ul className="grid h-[64px] grid-cols-5">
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
                <span className="flex size-9 items-center justify-center rounded-[10px] bg-accent text-white">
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
    { to: '/about', label: 'About & impact', icon: Info },
  ]
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-ink-900/8 bg-white/60 px-3 py-5 md:flex lg:w-64">
      <div className="px-2">
        <Wordmark />
      </div>
      <NavLink
        to="/new"
        className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-[10px] bg-accent px-4 text-[15px] font-medium text-white hover:bg-accent-strong"
      >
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
                      ? 'bg-ink-100 text-ink-950'
                      : 'text-ink-700 hover:bg-ink-100/60 hover:text-ink-950'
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
      <p className="mt-auto px-3 text-xs leading-5 text-ink-500">
        Help from people already on your way
      </p>
    </aside>
  )
}
