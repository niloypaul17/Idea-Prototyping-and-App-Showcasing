// Shabash points and trust levels: the names, the sticker list and the plain-words "what next".
// The rules themselves live in the database (trust_level, give_kudos); this only explains them.
import { Handshake, Heart, HandHeart, Lightbulb, LifeBuoy, Zap, type LucideIcon } from 'lucide-react'
import { t } from './i18n.ts'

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
  if (p.struck) return t('Your trust is paused while the admins look at a report. Write to us from Contact if you need help.')
  if (p.level >= 3) return t('You are a Guardian. Thank you for keeping this community safe.')
  if (p.level >= 2) return t('You can carry items in Relay Chain. Keep helping and being kind.')
  if (p.level < 1) return t('Help someone once, or sign up with a university email, to become Known.')
  const todo: string[] = []
  const add = (n: number, one: string, many: string) => n > 0 && todo.push(n === 1 ? t(one) : t(many, { n }))
  add(5 - p.helps, '1 more help', '{n} more helps')
  add(3 - p.people_helped, 'help 1 more different person', 'help {n} more different people')
  add(3 - p.raters, '1 more rating from different people', '{n} more ratings from different people')
  if (p.raters >= 3 && p.avg_rating < 4) todo.push(t('an average rating of 4 or more'))
  if (p.days_here < 14) todo.push(t('{n} more days here', { n: 14 - p.days_here }))
  return todo.length ? t('To become Trusted: {todo}.', { todo: todo.join(', ') }) : t('You meet every step. Trusted is applied on your next help.')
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
