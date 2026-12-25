// Words that come from the database (errors, notifications) are plain English sentences, some with a name or a
// number inside. Here they get the app's words (circle = community, tour = event) and are translated.
import { t } from './i18n.ts'

const SAME: [RegExp, string][] = [
  [/\bcircles\b/g, 'communities'], [/\bCircles\b/g, 'Communities'], [/\bcircle\b/g, 'community'], [/\bCircle\b/g, 'Community'],
  [/\btours\b/g, 'events'], [/\btour\b/g, 'event'], [/\bTour\b/g, 'Event'],
]
export const appWords = (s: string) => SAME.reduce((x, [from, to]) => x.replace(from, to), s).replace(/\ba event/g, 'an event')

const TEMPLATES = [
  'You have {n} credits and this needs {m}. Help someone to earn more.',
  'You need {n} credits for this. Help someone to earn more.',
  'You need {n} credits for this relay. Help someone to earn more.',
  'This chain has {n} carriers: offer at least {m} credits so each one earns',
]
const NOTES = [
  'Cancelled: {title}', 'Tour cancelled: {title}', 'You are now the admin of {title}', 'You were added to {title}.', 'New message about {title}',
  '{name} wrote to everyone in {title}', '{name} mentioned you in {title}', '{name} wants to join {title}.',
  '{name} tagged you.', '{name} wants to follow you.', '{name} wants to shake hands.', '{name} reacted to your post.', '{name} reacted to your story.', '{name} follows you.', '{name} shared your post.',
]

/** Which template a sentence was made from, and what was filled in. */
export function matchTemplate(s: string, list: string[]): [string, Record<string, string>] | null {
  for (const key of list) {
    const names = [...key.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
    const re = new RegExp('^' + key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (_, k) => (k.length === 1 ? '(\\d+)' : '(.+?)')) + '$', 's')
    const m = re.exec(s)
    if (m) return [key, Object.fromEntries(names.map((n, i) => [n, m[i + 1]]))]
  }
  return null
}

export function dbText(message: string): string {
  const s = appWords(message)
  const m = matchTemplate(s, TEMPLATES)
  return m ? t(...m) : t(s)
}

/** A notification's title or line. The names of people and events in it stay as they are. */
export function noteText(s: string): string {
  const m = matchTemplate(s, NOTES)
  return m ? t(...m) : t(appWords(s))
}
