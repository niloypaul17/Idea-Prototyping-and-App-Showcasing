import {
  BriefcaseBusiness,
  Gamepad2,
  HeartHandshake,
  History,
  House,
  Info,
  Mountain,
  Route,
  Settings as SettingsIcon,
  ShieldCheck,
  Timer,
  User,
  Wallet,
} from 'lucide-react'

export type NavRow = { to: string; label: string; icon: typeof House }
export type NavGroup = { title?: string; rows: NavRow[] }

// One list for the laptop sidebar and the phone's slide-in side bar, so they never drift apart.
// The phone bottom bar shows the first five rows plus "More" (see AppShell.tsx).
export const MAIN_ROWS: NavRow[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/nearby', label: 'Help', icon: HeartHandshake },
  { to: '/games', label: 'Games', icon: Gamepad2 },
  { to: '/tours', label: 'Tours', icon: Mountain },
  { to: '/opportunities', label: 'Jobs', icon: BriefcaseBusiness },
]

export const MORE_GROUPS: NavGroup[] = [
  {
    title: 'You',
    rows: [
      { to: '/me', label: 'Profile', icon: User },
      { to: '/wallet', label: 'Points', icon: Wallet },
      { to: '/history', label: 'History', icon: History },
      { to: '/route', label: 'My way', icon: Route },
      { to: '/spare', label: 'Spare minutes', icon: Timer },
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
export const ADMIN_GROUP: NavGroup = {
  title: 'Admin',
  rows: [{ to: '/admin', label: 'Admin panel', icon: ShieldCheck }],
}

// Which tab a path belongs to, so "Help" stays lit on Ask, a request page, Quick scan and so on.
export function tabFor(path: string): string | null {
  if (path === '/') return '/'
  if (/^\/(nearby|new|post|scan|spare)(\/|$)/.test(path)) return '/nearby'
  if (/^\/games(\/|$)/.test(path)) return '/games'
  if (/^\/tours(\/|$)/.test(path)) return '/tours'
  if (/^\/opportunities(\/|$)/.test(path)) return '/opportunities'
  return null
}
