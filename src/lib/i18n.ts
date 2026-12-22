// English and Bangla. The English words are the key: t('Sign in') gives the Bangla from src/lib/bn.ts, or the English
// itself when a text has no Bangla yet. The Bangla list is only downloaded by people who use it.
//   t('Hi, {name}', { name })   puts values in; numbers get Bangla digits
//   num(12)                     a number in the chosen language's digits
// The choice is saved on the device (hm-lang). First visit: Bangla when the phone itself is set to Bangla.
import { useSyncExternalStore } from 'react'

export type Lang = 'en' | 'bn'
const KEY = 'hm-lang'

let lang: Lang = 'en'
let words: Record<string, string> = {}
const watchers = new Set<() => void>()

export function savedLang(): Lang {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'en' || v === 'bn') return v
  } catch {
    /* private mode */
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('bn') ? 'bn' : 'en'
}

export const getLang = () => lang

/** Change the language of the whole app at once. `keep` = remember it (not for the guess at the first visit). */
export async function setLang(next: Lang, keep = true) {
  if (next === 'bn' && !Object.keys(words).length) words = (await import('./bn.ts')).default
  lang = next
  document.documentElement.lang = next
  if (keep)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* private mode: this visit only */
    }
  watchers.forEach((w) => w())
}

/** A number (or a text with digits) in the chosen language: 12 -> ১২ */
export const num = (v: number | string) =>
  lang === 'bn' ? String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) : String(v)

export function t(en: string, values?: Record<string, string | number>): string {
  const s = lang === 'bn' ? (words[en] ?? en) : en
  if (!values) return s
  return s.replace(/\{(\w+)\}/g, (all, k: string) => {
    const v = values[k]
    return v === undefined ? all : typeof v === 'number' ? num(v) : v
  })
}

/** Money: 1,20,000 in both languages. */
export const moneyLocale = () => (lang === 'bn' ? 'bn-BD' : 'en-IN')
/** The language now, for dates and voices: new Date().toLocaleDateString(locale()) */
export const locale = () => (lang === 'bn' ? 'bn-BD' : 'en-GB')

/** Read by App, so every screen is drawn again when the language changes; and by the switch itself. */
export const useLang = () =>
  useSyncExternalStore(
    (w) => (watchers.add(w), () => void watchers.delete(w)),
    () => lang,
    () => lang,
  )
