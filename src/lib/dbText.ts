// Words that come from the database (errors, notifications) are plain English sentences, some with a name or a
// number inside. Here they get the app's words (circle = community, tour = event) and are translated.
import { matchTemplate, NOTE_TEMPLATES } from '../../supabase/functions/_shared/notes.ts'
import { t } from './i18n.ts'

export { matchTemplate }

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
const NOTES = Object.keys(NOTE_TEMPLATES)

export function dbText(message: string): string {
  if (message.includes('row-level security')) return t('That was not accepted. If it was a file, the storage may be full.')
  const s = appWords(message)
  const m = matchTemplate(s, TEMPLATES)
  return m ? t(...m) : t(s)
}

/** A notification's title or line. The names of people and events in it stay as they are. */
export function noteText(s: string): string {
  const m = matchTemplate(s, NOTES)
  return m ? t(...m) : t(appWords(s))
}
