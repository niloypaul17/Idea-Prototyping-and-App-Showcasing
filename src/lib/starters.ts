// The questions Haatmilao AI offers before you type: they fit the page that is open. Tested in tests/starters.test.ts.
import { BedDouble, BellOff, BriefcaseBusiness, Building2, CalendarHeart, Dices, Download, Eye, Flag, Flame, Gamepad2, HeartHandshake, Link2, ListChecks, Lock, MapPinned, MessageCircle, Route, Send, ShieldCheck, Trash2, Upload, UserPlus, Wallet, type LucideIcon } from 'lucide-react'
export type Starter = { label: string; icon: LucideIcon; sec: string } // sec: the colour of a section (index.css)
const USUAL: Starter[] = [
  { label: 'How do Shabash points work?', icon: Wallet, sec: 'points' }, { label: 'Help me ask for something', icon: HeartHandshake, sec: 'help' }, { label: 'Open games', icon: Gamepad2, sec: 'games' }, { label: 'Message my tour group', icon: MessageCircle, sec: 'events' },
]
const PAGES: [RegExp, Starter[]][] = [
  [/^\/(nearby|new|route|spare|scan|active|post)(\/|$)/, [
    { label: 'Help me ask for something', icon: HeartHandshake, sec: 'help' }, { label: 'How does My way work?', icon: Route, sec: 'home' }, { label: 'What is a Relay Chain?', icon: Link2, sec: 'games' }, { label: 'How do I stay safe when I help someone?', icon: ShieldCheck, sec: 'jobs' },
  ]],
  [/^\/events(\/|$)/, [{ label: 'Message my tour group', icon: MessageCircle, sec: 'events' }, { label: 'How do I invite friends to an event?', icon: UserPlus, sec: 'help' }, { label: 'How do we split the costs?', icon: Wallet, sec: 'points' }, { label: 'What can I do in an event?', icon: CalendarHeart, sec: 'jobs' }]],
  [/^\/(tickets|stay)(\/|$)/, [{ label: 'How does Book a stay work?', icon: BedDouble, sec: 'tolet' }, { label: 'How do I plan a tour with friends?', icon: MapPinned, sec: 'help' }, { label: 'Open my events', icon: CalendarHeart, sec: 'events' }]],
  [/^\/games(\/|$)/, [{ label: 'How do I upload a game?', icon: Upload, sec: 'games' }, { label: 'What are the daily games?', icon: Dices, sec: 'help' }, { label: 'Can games give me points?', icon: Wallet, sec: 'points' }]],
  [/^\/opportunities(\/|$)/, [{ label: 'How do I post a job?', icon: BriefcaseBusiness, sec: 'jobs' }, { label: 'How do I spot a fake job?', icon: ShieldCheck, sec: 'help' }, { label: 'How do I apply for a job?', icon: Send, sec: 'tolet' }]],
  [/^\/to-let(\/|$)/, [{ label: 'How do I post a to-let?', icon: Building2, sec: 'tolet' }, { label: 'What should I check before I rent?', icon: ListChecks, sec: 'jobs' }]],
  [/^\/(wallet|history)(\/|$)/, [{ label: 'How do Shabash points work?', icon: Wallet, sec: 'points' }, { label: 'What is a streak?', icon: Flame, sec: 'help' }, { label: 'How do I earn more points?', icon: HeartHandshake, sec: 'jobs' }]],
  [/^\/(messages|notifications)(\/|$)/, [{ label: 'Who can read my messages?', icon: Lock, sec: 'events' }, { label: 'How do I mute a chat?', icon: BellOff, sec: 'tolet' }, { label: 'How do I report someone?', icon: Flag, sec: 'help' }]],
  [/^\/(me|settings|privacy|u)(\/|$)/, [{ label: 'What can other people see about me?', icon: Eye, sec: 'tolet' }, { label: 'How do I download my data?', icon: Download, sec: 'events' }, { label: 'How do I delete my account?', icon: Trash2, sec: 'help' }]],
]
export const startersFor = (path: string): Starter[] => PAGES.find(([r]) => r.test(path))?.[1] ?? USUAL
