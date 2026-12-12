// The cards in the welcome page's feature ring (nine first, six newer ones added 7 Dec). Each card has a small "scene" that plays its
// animation every time the card reaches the front (CSS in welcome.css: `.ring-card[data-active="true"] .fx-*`).
// When a card is not at the front, every scene simply shows its finished state.
import type { ComponentType, ReactNode } from 'react'
import {
  BadgeCheck,
  Briefcase,
  Coins,
  Flame,
  Gamepad2,
  Map,
  Droplet,
  Languages,
  Package,
  QrCode,
  Route,
  Timer,
  UsersRound,
} from 'lucide-react'

import { ActiveGlyph, AiGlyph } from './NowGlyphs'
import {
  ActiveScene,
  AiScene,
  BloodScene,
  CreditsScene,
  GamesScene,
  OpportunitiesScene,
  ProofScene,
  QrScene,
  RelayScene,
  RouteScene,
  SpareScene,
  StreakScene,
  ToursScene,
  TwinsScene,
  WriterScene,
} from './featureScenes'

export type Feature = {
  key: string
  // a lucide icon or one of our own (Active now, Haatmilao AI)
  icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
  label: string
  title: string
  line: string
  soon?: boolean
  scene: () => ReactNode
}

export const FEATURES: Feature[] = [
  {
    key: 'route',
    icon: Route,
    label: 'On your way',
    title: 'Help from someone already passing',
    line: 'Rafi walks past the library on the way to class.',
    scene: RouteScene,
  },
  {
    key: 'writer',
    icon: Languages,
    label: 'Ask in your words',
    title: 'Bangla, English or Banglish',
    line: 'Type it the way you talk; the app fills in the details.',
    scene: WriterScene,
  },
  {
    key: 'qr',
    icon: QrCode,
    label: 'QR handshake',
    title: 'Meet, scan, done',
    line: 'A help counts only after both of you scan.',
    scene: QrScene,
  },
  {
    key: 'credits',
    icon: Coins,
    label: 'Points',
    title: 'Thanks that counts',
    line: 'Help someone, get a thank-you card, and earn the trust to do more.',
    scene: CreditsScene,
  },
  {
    key: 'proof',
    icon: BadgeCheck,
    label: 'Proof of Help',
    title: 'A record you can show',
    line: 'Every scanned handshake adds to your profile.',
    scene: ProofScene,
  },
  {
    key: 'blood',
    icon: Droplet,
    label: 'Urgent',
    title: 'Blood requests go first',
    line: 'Marked urgent and shown to people nearby.',
    scene: BloodScene,
  },
  {
    key: 'relay',
    icon: Package,
    label: 'Relay Chain',
    title: 'Hand it along the way',
    line: 'A delivery passed between people already travelling.',
    scene: RelayScene,
  },
  {
    key: 'spare',
    icon: Timer,
    label: 'Spare Minutes',
    title: 'Use ten free minutes',
    line: 'Quick asks that fit the time you have where you are.',
    scene: SpareScene,
  },
  {
    key: 'twins',
    icon: UsersRound,
    label: 'Route Twins',
    title: 'Same route, every day',
    line: 'Meet people who take your bus, with a women-only option.',
    scene: TwinsScene,
  },
  {
    key: 'games',
    icon: Gamepad2,
    label: 'Daily games',
    title: 'Six quick games a day',
    line: 'Learn the app by playing; scores are checked on the server.',
    scene: GamesScene,
  },
  {
    key: 'active',
    icon: ActiveGlyph,
    label: 'Active now',
    title: 'Everything going on, in one place',
    line: 'Helps, relay legs and tours that need you, most urgent first.',
    scene: ActiveScene,
  },
  {
    key: 'ai',
    icon: AiGlyph,
    label: 'Haatmilao AI',
    title: 'Ask how anything works',
    line: 'An assistant that knows the app and points you to the next step.',
    scene: AiScene,
  },
  {
    key: 'tours',
    icon: Map,
    label: 'Tours',
    title: 'Plan a trip with friends',
    line: 'Where, when and where to meet, shared with an invite code.',
    scene: ToursScene,
  },
  {
    key: 'opportunities',
    icon: Briefcase,
    label: 'Opportunities',
    title: 'Jobs, internships and rooms',
    line: 'Posted by members; your CV goes only to the poster.',
    scene: OpportunitiesScene,
  },
  {
    key: 'streak',
    icon: Flame,
    label: 'Streak',
    title: 'One streak for helping and games',
    line: 'Help or win a daily game each day; helping days earn bonus Shabash points.',
    scene: StreakScene,
  },
]
