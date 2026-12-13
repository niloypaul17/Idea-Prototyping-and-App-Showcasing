// Shabash points and trust levels: the names, the sticker list and the plain-words "what next".
// The rules themselves live in the database (trust_level, give_kudos); this only explains them.
import { Handshake, Heart, HandHeart, Lightbulb, LifeBuoy, Zap, type LucideIcon } from 'lucide-react'

export type Sticker = 'thanks' | 'lifesaver' | 'speedy' | 'kind' | 'genius' | 'teamwork'

export const STICKERS: Record<Sticker, { label: string; icon: LucideIcon }> = {
  thanks: { label: 'Thank you', icon: Heart },
  lifesaver: { label: 'Lifesaver', icon: LifeBuoy },
  speedy: { label: 'Speedy', icon: Zap },
  kind: { label: 'So kind', icon: HandHeart },
  genius: { label: 'Big brain', icon: Lightbulb },
  teamwork: { label: 'Teamwork', icon: Handshake },
}
export const STICKER_KEYS = Object.keys(STICKERS) as Sticker[]

export const TRUST_NAMES = ['New', 'Known', 'Trusted', 'Guardian'] as const

export const TRUST_UNLOCKS = [
  'Ask for help and help others.',
  'Share your exact spot with a helper.',
  'Carry items in Relay Chain.',
  'Vouched by the admins; helps keep the community safe.',
]

export type TrustProgress = {
  level: number
  helps: number
  people_helped: number
  raters: number
  avg_rating: number
  days_here: number
  verified: boolean
  struck: boolean
}

/** One plain sentence about the next step. */
export function nextStep(p: TrustProgress): string {
  if (p.struck) return 'Your trust is paused while the admins look at a report. Write to us from Contact if you need help.'
  if (p.level >= 3) return 'You are a Guardian. Thank you for keeping this community safe.'
  if (p.level >= 2) return 'You can carry items in Relay Chain. Keep helping and being kind.'
  if (p.level < 1) return 'Help someone once, or sign up with a university email, to become Known.'
  const todo: string[] = []
  if (p.helps < 5) todo.push(`${5 - p.helps} more ${5 - p.helps === 1 ? 'help' : 'helps'}`)
  if (p.people_helped < 3) todo.push(`help ${3 - p.people_helped} more different ${3 - p.people_helped === 1 ? 'person' : 'people'}`)
  if (p.raters < 3) todo.push(`${3 - p.raters} more ${3 - p.raters === 1 ? 'rating' : 'ratings'} from different people`)
  else if (p.avg_rating < 4) todo.push('an average rating of 4 or more')
  if (p.days_here < 14) todo.push(`${14 - p.days_here} more days here`)
  return todo.length ? `To become Trusted: ${todo.join(', ')}.` : 'You meet every step. Trusted is applied on your next help.'
}

export type BadgeInput = { helps: number; kudos: number; level: number; bestStreak: number }

/** Badges shown on the Shabash points page, earned from numbers we already have. */
export function badgesFor(b: BadgeInput): { key: string; label: string; got: boolean }[] {
  return [
    { key: 'first', label: 'First help', got: b.helps >= 1 },
    { key: 'ten', label: '10 helps', got: b.helps >= 10 },
    { key: 'thanked', label: 'First thank-you', got: b.kudos >= 1 },
    { key: 'loved', label: '10 thank-yous', got: b.kudos >= 10 },
    { key: 'streak', label: '7-day streak', got: b.bestStreak >= 7 },
    { key: 'trusted', label: 'Trusted', got: b.level >= 2 },
  ]
}
