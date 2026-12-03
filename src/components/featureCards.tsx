// The nine cards in the welcome page's feature ring. Each card has a small "scene" that plays its
// animation every time the card reaches the front (CSS in welcome.css: `.ring-card[data-active="true"] .fx-*`).
// When a card is not at the front, every scene simply shows its finished state.
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  BadgeCheck,
  Coins,
  Droplet,
  Languages,
  Package,
  QrCode,
  Route,
  Timer,
  UsersRound,
} from 'lucide-react'

import {
  BloodScene,
  CreditsScene,
  ProofScene,
  QrScene,
  RelayScene,
  RouteScene,
  SpareScene,
  TwinsScene,
  WriterScene,
} from './featureScenes'

export type Feature = {
  key: string
  icon: LucideIcon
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
    line: 'Rafi walks past the library on his way to class.',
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
    line: 'Credits move only after both of you scan.',
    scene: QrScene,
  },
  {
    key: 'credits',
    icon: Coins,
    label: 'Time credits',
    title: 'Pay with time, never money',
    line: 'Help someone today, get help back tomorrow.',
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
    soon: true,
    scene: RelayScene,
  },
  {
    key: 'spare',
    icon: Timer,
    label: 'Spare Minutes',
    title: 'Use ten free minutes',
    line: 'Quick asks that fit the time you have where you are.',
    soon: true,
    scene: SpareScene,
  },
  {
    key: 'twins',
    icon: UsersRound,
    label: 'Route Twins',
    title: 'Same route, every day',
    line: 'Meet people who take your bus, with a women-only option.',
    soon: true,
    scene: TwinsScene,
  },
]
