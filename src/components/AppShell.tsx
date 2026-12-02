import { NavLink, Outlet } from 'react-router'
import { Map, Plus, Route, User, Wallet } from 'lucide-react'

const tabs = [
  { to: '/', label: 'Nearby', icon: Map },
  { to: '/route', label: 'My way', icon: Route },
  { to: '/new', label: 'Ask', icon: Plus, primary: true },
  { to: '/wallet', label: 'Credits', icon: Wallet },
  { to: '/me', label: 'Me', icon: User },
]

// Layout for signed-in screens: the page on top, a fixed bottom navigation bar below.
// Width is capped so tablets and laptops show a phone-shaped column with no horizontal scroll.
export function AppShell() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-paper">
      <main className="flex-1 pb-[calc(76px+env(safe-area-inset-bottom))]">
        <Outlet />
      </main>
      <nav
        className="fixed inset-x-0 bottom-0 z-[1000] mx-auto w-full max-w-[480px] border-t border-ink-900/8 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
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
    </div>
  )
}
