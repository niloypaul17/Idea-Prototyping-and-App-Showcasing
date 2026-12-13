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
  by: [string, string] // who posts it, and in which community (a feed post, not a feature list)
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
    by: ['Niloy', 'AIUB Campus'],
    title: 'Heading past the library in 8 minutes',
    line: 'Anyone need something picked up? Ask in your community and someone close by says yes.',
    scene: RouteScene,
  },
  {
    key: 'writer',
    icon: Languages,
    label: 'Ask in your words',
    by: ['Arnob', 'AIUB Campus'],
    title: 'Asked in Banglish, posted in seconds',
    line: 'Type it the way you talk; the app fills in the details.',
    scene: WriterScene,
  },
  {
    key: 'qr',
    icon: QrCode,
    label: 'QR handshake',
    by: ['Niloy', 'AIUB Campus'],
    title: 'Handshake done',
    line: 'A help counts only after both of you scan.',
    scene: QrScene,
  },
  {
    key: 'games',
    icon: Gamepad2,
    label: 'Games',
    by: ['Arnob', 'AIUB Campus'],
    title: 'New game: Firefly Jar',
    line: 'Members upload games, an admin checks them, then everyone plays. Six daily games too.',
    scene: GamesScene,
  },
  {
    key: 'tours',
    icon: Map,
    label: 'Tours',
    by: ['Niloy', 'Sajek trip group'],
    title: 'Sajek trip: plan, costs, chat',
    line: 'Plan the days, split costs and chat privately. Friends join with an invite code.',
    scene: ToursScene,
  },
  {
    key: 'jobs',
    icon: Briefcase,
    label: 'Jobs',
    by: ['Arnob', 'AIUB Campus'],
    title: 'Part-time maths tutor wanted',
    line: 'Jobs and internships posted by members. Your CV goes only to the poster.',
    scene: OpportunitiesScene,
  },
  {
    key: 'tolet',
    icon: Building2,
    label: 'To-let',
    by: ['Niloy', 'Kuratoli area'],
    title: 'Room for a student, 3 photos',
    line: 'Members post rooms and flats. Never pay a fee just to see one.',
    scene: ToLetScene,
  },
  {
    key: 'points',
    icon: Coins,
    label: 'Shabash points',
    by: ['Haatmilao', 'Your community'],
    title: 'Thanks that counts',
    line: 'Help someone, get a thank-you card and earn trust. Shabash points, never money.',
    scene: CreditsScene,
  },
  {
    key: 'streak',
    icon: Flame,
    label: 'Streak',
    by: ['Haatmilao', 'Your community'],
    title: 'One streak for helping and games',
    line: 'Help someone or win a daily game each day to keep it going.',
    scene: StreakScene,
  },
  {
    key: 'proof',
    icon: BadgeCheck,
    label: 'Proof of Help',
    by: ['Arnob', 'AIUB Campus'],
    title: 'A record you can show',
    line: 'Every scanned handshake adds to your profile.',
    scene: ProofScene,
  },
  {
    key: 'ai',
    icon: AiGlyph,
    label: 'Haatmilao AI',
    by: ['Haatmilao AI', 'Your community'],
    title: 'Ask how anything works',
    line: 'An assistant that knows the app and points you to the next step.',
    scene: AiScene,
  },
]
