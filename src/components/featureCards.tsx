// The cards in the welcome page's feature ring, and the icons of the sign-in ring. They show the parts of the
// community app (updated 13 Dec 2026): Help (with Ask, Spare minutes, relays and Route Twins inside it), Games,
// Tours, Jobs, To-let, Points, the streak and Haatmilao AI. Each card has a small "scene" that plays its
// animation every time the card reaches the front (CSS in welcome.css: `.ring-card[data-active="true"] .fx-*`).
// When a card is not at the front, every scene simply shows its finished state.
import type { ComponentType, ReactNode } from 'react'
import { BadgeCheck, Briefcase, Building2, Coins, Flame, Gamepad2, HeartHandshake, Languages, Map, QrCode } from 'lucide-react'

import { AiGlyph } from './NowGlyphs'
import {
  AiScene,
  CreditsScene,
  GamesScene,
  OpportunitiesScene,
  ProofScene,
  QrScene,
  RouteScene,
  StreakScene,
  ToLetScene,
  ToursScene,
  WriterScene,
} from './featureScenes'

export type Feature = {
  key: string
  // a lucide icon or one of our own (Haatmilao AI)
  icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
  label: string
  title: string
  line: string
  soon?: boolean
  scene: () => ReactNode
}

export const FEATURES: Feature[] = [
  {
    key: 'help',
    icon: HeartHandshake,
    label: 'Help',
    title: 'Help from people close by',
    line: 'Ask in your community; someone passing by picks it up. Also quick scan, spare minutes and relays.',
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
    key: 'games',
    icon: Gamepad2,
    label: 'Games',
    title: 'Play and share games',
    line: 'Play games made by members, upload your own, and win the daily games.',
    scene: GamesScene,
  },
  {
    key: 'tours',
    icon: Map,
    label: 'Tours',
    title: 'Plan a trip with friends',
    line: 'Where, when and where to meet, with a private chat, shared with an invite code.',
    scene: ToursScene,
  },
  {
    key: 'jobs',
    icon: Briefcase,
    label: 'Jobs',
    title: 'Jobs and internships',
    line: 'Posted by members; your CV goes only to the poster.',
    scene: OpportunitiesScene,
  },
  {
    key: 'tolet',
    icon: Building2,
    label: 'To-let',
    title: 'Rooms and flats',
    line: 'Members post a room or flat with photos. Never pay a fee just to see one.',
    scene: ToLetScene,
  },
  {
    key: 'points',
    icon: Coins,
    label: 'Shabash points',
    title: 'Thanks that counts',
    line: 'Help someone, get a thank-you card, and earn the trust to do more. Never money.',
    scene: CreditsScene,
  },
  {
    key: 'streak',
    icon: Flame,
    label: 'Streak',
    title: 'One streak for helping and games',
    line: 'Help or win a daily game each day to keep it going.',
    scene: StreakScene,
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
    key: 'ai',
    icon: AiGlyph,
    label: 'Haatmilao AI',
    title: 'Ask how anything works',
    line: 'An assistant that knows the app and points you to the next step.',
    scene: AiScene,
  },
]
