import {
  Activity,
  Clock3,
  Dices,
  Route,
  Users,
  Bot,
  Building2,
  BookOpenText,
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

// To-let has its own page and its own button (not in the bottom bar)
export const TO_LET = '/to-let'

export const MAIN_ROWS: NavRow[] = [
  { to: '/', label: 'Home', icon: House, sec: 'sec-home' },
  { to: '/nearby', label: 'Help', icon: HeartHandshake, sec: 'sec-help' },
  { to: '/games', label: 'Games', icon: Gamepad2, sec: 'sec-games' },
  { to: '/events', label: 'Events', icon: CalendarHeart, sec: 'sec-events' },
  { to: '/opportunities', label: 'Jobs', icon: BriefcaseBusiness, sec: 'sec-jobs' },
]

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
  { to: '/opportunities/new?kind=tuition', label: 'Post tuition', icon: BookOpenText, sec: 'sec-jobs' },
  { to: '/opportunities/new?kind=to_let', label: 'Post a to-let', icon: Building2, sec: 'sec-tolet' },
  { to: '/scan', label: 'Scan a code', icon: ScanLine, sec: 'sec-ai' },
]

const MESSAGES: NavRow = { to: '/messages', label: 'Messages', icon: MessageCircle, sec: 'sec-tolet' }
const PROFILE: NavRow = { to: '/me', label: 'Profile', icon: User }
const HISTORY: NavRow = { to: '/history', label: 'History', icon: History }
const SETTINGS: NavRow = { to: '/settings', label: 'Settings', icon: SettingsIcon }
const ABOUT: NavRow = { to: '/about', label: 'About & impact', icon: Info }

// The phone's bottom bar (owner, 25 Dec): Messages beside Home, Profile at the far right
export const BAR_ROWS: NavRow[] = [MAIN_ROWS[0], MESSAGES, ...MAIN_ROWS.slice(1, 4), PROFILE]

// The laptop's side bar: what people open most comes first, then the parts of the app, then what is mine
export const SIDE_GROUPS: NavGroup[] = [
  { rows: [MAIN_ROWS[0], MESSAGES, PROFILE] },
  { title: 'Community', rows: [...MAIN_ROWS.slice(1), TO_LET_ROW] },
  { title: 'You', rows: [{ to: '/wallet', label: 'Points', icon: Wallet }, HISTORY, SETTINGS, ABOUT] },
]

// The phone's side bar holds only what is NOT on Home and not in the top or bottom bar (owner, 25 Dec; tests/nav.test.ts)
export const SHORTCUTS: NavRow[] = [
  { to: '/people', label: 'Find people', icon: Users, sec: 'sec-home' },
  { to: '/active', label: 'Active now', icon: Activity, sec: 'sec-help' },
  { to: '/route', label: 'My way', icon: Route, sec: 'sec-jobs' },
  { to: '/spare', label: 'Spare minutes', icon: Clock3, sec: 'sec-points' },
  { to: '/scan', label: 'Quick scan', icon: ScanLine, sec: 'sec-ai' },
  { to: '/games/daily', label: 'Daily games', icon: Dices, sec: 'sec-games' },
  { to: '/tickets', label: 'Tickets', icon: Ticket, sec: 'sec-events' },
  { to: '/stay', label: 'Hotels', icon: BedDouble, sec: 'sec-tolet' },
]
export const DRAWER_ROWS: NavRow[] = [HISTORY, SETTINGS, ABOUT]

// every page of the lists above that is no part of the app of its own: for the search box and the page headers
export const OWN_PAGES: NavRow[] = [MESSAGES, { to: '/notifications', label: 'Notifications', icon: Bell }, PROFILE, HISTORY, SETTINGS, ABOUT]

// only for Haatmilao's main admins (the database decides who they are)
export const ADMIN_ROW: NavRow = { to: '/admin', label: 'Admin panel', icon: ShieldCheck }

// Which tab a path belongs to, so "Help" stays lit on Ask, a request page, Quick scan and so on.
export function tabFor(path: string): string | null {
  if (path === '/') return '/'
  if (/^\/(nearby|new|post|scan|spare|route|active)(\/|$)/.test(path)) return '/nearby'
  if (/^\/games(\/|$)/.test(path)) return '/games'
  if (/^\/(events|tours|tickets|stay)(\/|$)/.test(path)) return '/events'
  if (/^\/opportunities(\/|$)/.test(path)) return '/opportunities'
  if (/^\/to-let(\/|$)/.test(path)) return TO_LET
  if (/^\/messages(\/|$)/.test(path)) return '/messages'
  if (path === '/me') return '/me'
  return null
}

/** The page one level up: where the back button leads (lib/trail.ts). */
export function parentOf(path: string): string {
  if (path.startsWith('/admin/')) return '/admin'
  if (path.startsWith('/circle-admin/')) return '/settings'
  if (path.startsWith('/messages/')) return '/messages'
  if (path.startsWith('/settings/')) return '/settings'
  if (/^\/games\/g\/[^/]+\/edit$/.test(path)) return path.slice(0, -5)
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
  const rows = [...Object.values(SECTION_TABS).flat(), ...PARTS, ...OWN_PAGES]
  const row = rows.filter((r) => path === r.to || path.startsWith(r.to + '/')).sort((a, b) => b.to.length - a.to.length)[0] as NavRow | undefined
  return { icon: row?.icon ?? part?.icon ?? Users, sec: part?.sec ?? (path === '/wallet' ? 'sec-points' : 'sec-home') }
}
