import {
  Building2,
  BriefcaseBusiness,
  Gamepad2,
  HeartHandshake,
  Bell,
  History,
  House,
  Info,
  Mountain,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react'

export type NavRow = { to: string; label: string; icon: typeof House }
export type NavGroup = { title?: string; rows: NavRow[] }

// One list for the laptop sidebar and the phone's slide-in side bar, so they never drift apart.
// The phone bottom bar shows these five rows plus "More" (see AppShell.tsx).
// To-let has its own page and its own button (not in the bottom bar)
export const TO_LET = '/to-let'

export const MAIN_ROWS: NavRow[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/nearby', label: 'Help', icon: HeartHandshake },
  { to: '/games', label: 'Games', icon: Gamepad2 },
  { to: '/tours', label: 'Tours', icon: Mountain },
  { to: '/opportunities', label: 'Jobs', icon: BriefcaseBusiness },
]

// not in the phone's bottom bar (it lives in More); the laptop sidebar lists it after Jobs
export const TO_LET_ROW: NavRow = { to: TO_LET, label: 'To-let', icon: Building2 }

export const MORE_GROUPS: NavGroup[] = [
  {
    title: 'You',
    rows: [
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/people', label: 'People', icon: Search },
      { to: '/me', label: 'Profile', icon: User },
      { to: '/wallet', label: 'Points', icon: Wallet },
      { to: '/history', label: 'History', icon: History },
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
  if (/^\/(nearby|new|post|scan|spare|route|active)(\/|$)/.test(path)) return '/nearby'
  if (/^\/games(\/|$)/.test(path)) return '/games'
  if (/^\/tours(\/|$)/.test(path)) return '/tours'
  if (/^\/opportunities(\/|$)/.test(path)) return '/opportunities'
  if (/^\/to-let(\/|$)/.test(path)) return TO_LET
  return null
}

// Sub-tabs inside a bottom-bar section, so one tab holds everything of its kind (see SectionTabs.tsx).
export const SECTION_TABS: Record<string, { to: string; label: string }[]> = {
  '/nearby': [
    { to: '/nearby', label: 'Help' },
    { to: '/new', label: 'Ask' },
    { to: '/route', label: 'My way' },
    { to: '/spare', label: 'Spare minutes' },
    { to: '/scan', label: 'Quick scan' },
    { to: '/active', label: 'Active now' },
  ],
  '/games': [
    { to: '/games', label: 'Games' },
    { to: '/games/daily', label: 'Daily games' },
  ],
}
