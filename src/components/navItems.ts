import {
  Activity,
  Clock3,
  Dices,
  Route,
  Users,
  Bot,
  Building2,
  BriefcaseBusiness,
  BedDouble,
  Ticket,
  FolderOpen,
  Gamepad2,
  HeartHandshake,
  Bell,
  History,
  House,
  Info,
  CalendarHeart,
  MessageCircle,
  PenLine,
  ScanLine,
  Settings as SettingsIcon,
  ShieldCheck,
  User,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export type NavRow = { to: string; label: string; icon: typeof House; sec?: string } // sec: the section's colour class (index.css)
export type NavGroup = { title?: string; rows: NavRow[] }

// One list for the laptop sidebar and the phone's slide-in side bar, so they never drift apart.
// The phone bottom bar shows these five rows plus "More" (see AppShell.tsx).
// To-let has its own page and its own button (not in the bottom bar)
export const TO_LET = '/to-let'

export const MAIN_ROWS: NavRow[] = [
  { to: '/', label: 'Home', icon: House, sec: 'sec-home' },
  { to: '/nearby', label: 'Help', icon: HeartHandshake, sec: 'sec-help' },
  { to: '/games', label: 'Games', icon: Gamepad2, sec: 'sec-games' },
  { to: '/events', label: 'Events', icon: CalendarHeart, sec: 'sec-events' },
  { to: '/opportunities', label: 'Jobs', icon: BriefcaseBusiness, sec: 'sec-jobs' },
]

// not in the phone's bottom bar (it lives in More); the laptop sidebar lists it after Jobs
export const TO_LET_ROW: NavRow = { to: TO_LET, label: 'To-let', icon: Building2, sec: 'sec-tolet' }

// The parts of the app, shown as marigold badges on the welcome page and on Home. The AI opens a panel, not a page.
export const PARTS: NavRow[] = [
  ...MAIN_ROWS.slice(1),
  TO_LET_ROW,
  { to: '#ai', label: 'AI', icon: Bot, sec: 'sec-ai' },
  { to: '/wallet', label: 'Points', icon: Wallet, sec: 'sec-points' },
]

// Things to make or do, in one list for the Create menu (left bar, phone side bar), Home and the search box
export const ACTIONS: NavRow[] = [
  { to: '/new', label: 'Ask for help', icon: HeartHandshake, sec: 'sec-help' },
  { to: '/?post=1', label: 'New post', icon: PenLine, sec: 'sec-home' },
  { to: '/events/new', label: 'New event', icon: CalendarHeart, sec: 'sec-events' },
  { to: '/games/new', label: 'Add a game', icon: Gamepad2, sec: 'sec-games' },
  { to: '/opportunities/new', label: 'Post a job', icon: BriefcaseBusiness, sec: 'sec-jobs' },
  { to: '/opportunities/new?kind=to_let', label: 'Post a to-let', icon: Building2, sec: 'sec-tolet' },
  { to: '/scan', label: 'Scan a code', icon: ScanLine, sec: 'sec-ai' },
]

export const MORE_GROUPS: NavGroup[] = [
  {
    title: 'You',
    rows: [
      { to: '/messages', label: 'Messages', icon: MessageCircle },
      { to: '/notifications', label: 'Notifications', icon: Bell },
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
  if (/^\/(events|tours|tickets|stay)(\/|$)/.test(path)) return '/events'
  if (/^\/opportunities(\/|$)/.test(path)) return '/opportunities'
  if (/^\/to-let(\/|$)/.test(path)) return TO_LET
  return null
}

/** Where "back" leads when a page was opened from a link, so there is nothing to go back to. */
export function parentOf(path: string): string {
  if (path.startsWith('/admin/')) return '/admin'
  if (path.startsWith('/circle-admin/')) return '/settings'
  if (path.startsWith('/messages/')) return '/messages'
  if (/^\/games\/(?!new|mine|daily|g\/)/.test(path)) return '/games/daily'
  const tab = tabFor(path)
  return tab && tab !== path ? tab : '/'
}

// Sub-tabs inside a bottom-bar section, so one tab holds everything of its kind (see SectionTabs.tsx).
export const SECTION_TABS: Record<string, { to: string; label: string; icon: LucideIcon; pc?: true }[]> = {
  '/nearby': [
    { to: '/nearby', label: 'Help', icon: HeartHandshake },
    { to: '/new', label: 'Ask', icon: PenLine },
    { to: '/route', label: 'My way', icon: Route },
    { to: '/spare', label: 'Spare minutes', icon: Clock3 },
    { to: '/scan', label: 'Quick scan', icon: ScanLine },
    { to: '/active', label: 'Active now', icon: Activity },
  ],
  '/events': [
    { to: '/events', label: 'Events', icon: CalendarHeart },
    { to: '/tickets', label: 'Tickets', icon: Ticket },
    { to: '/stay', label: 'Hotels', icon: BedDouble },
  ],
  '/games': [
    { to: '/games', label: 'Games', icon: Gamepad2 },
    { to: '/games/daily', label: 'Daily games', icon: Dices },
    { to: '/games/mine', label: 'My games', icon: FolderOpen, pc: true }, // phones have the short list on Games
  ],
}

/** The icon and the section colour of a page, for its header (ui.tsx PageHeader) and the section's tabs. */
export function placeOf(path: string): { icon: LucideIcon; sec: string } {
  const tab = tabFor(path)
  const part = PARTS.find((p) => p.to === tab)
  const rows = [...Object.values(SECTION_TABS).flat(), ...PARTS, ...MORE_GROUPS.flatMap((g) => g.rows)]
  const row = rows.filter((r) => path === r.to || path.startsWith(r.to + '/')).sort((a, b) => b.to.length - a.to.length)[0] as NavRow | undefined
  return { icon: row?.icon ?? part?.icon ?? Users, sec: part?.sec ?? row?.sec ?? (path === '/wallet' ? 'sec-points' : 'sec-home') }
}
