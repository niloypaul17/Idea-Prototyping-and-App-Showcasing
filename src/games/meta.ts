// What the Games page shows for each game: name, one-line rule, icon and colour.
// The game screens themselves load on demand (GamePlay.tsx), so the hub stays light on mobile data.
import { Handshake, MapPinned, Package, ShieldCheck, Timer, Users, type LucideIcon } from 'lucide-react'
import type { GameId } from '../../supabase/functions/_shared/games/core.ts'
import { GAME_TITLES } from '../lib/gameStreak'

export type GameMeta = { id: GameId; title: string; rule: string; icon: LucideIcon; color: string }

export const GAME_LIST: GameMeta[] = [
  {
    id: 'relay-rush',
    title: GAME_TITLES['relay-rush'],
    rule: 'Hand a parcel from rider to rider across the city',
    icon: Package,
    color: '#0f7a4d',
  },
  {
    id: 'twin-trails',
    title: GAME_TITLES['twin-trails'],
    rule: 'Flip cards and find the Route Twins',
    icon: Users,
    color: '#6d4bd8',
  },
  {
    id: 'spare-dash',
    title: GAME_TITLES['spare-dash'],
    rule: 'Fit the most help into 15 minutes',
    icon: Timer,
    color: '#c46a12',
  },
  {
    id: 'safe-or-not',
    title: GAME_TITLES['safe-or-not'],
    rule: 'Five meet-ups: safe or not?',
    icon: ShieldCheck,
    color: '#b3261e',
  },
  {
    id: 'how-far',
    title: GAME_TITLES['how-far'],
    rule: 'Guess the distance between two Dhaka places',
    icon: MapPinned,
    color: '#0a7bbd',
  },
  {
    id: 'handshake-beat',
    title: GAME_TITLES['handshake-beat'],
    rule: 'Tap when the hands meet',
    icon: Handshake,
    color: '#c2367a',
  },
]

export const gameMeta = (id: string) => GAME_LIST.find((g) => g.id === id) ?? null
