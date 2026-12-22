// Small text helpers used across screens.
import { getLang, locale, num, t } from './i18n.ts'

export function timeAgo(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return t('just now')
  if (s < 3600) return t('{n} min ago', { n: Math.floor(s / 60) })
  if (s < 86400) return t('{n} h ago', { n: Math.floor(s / 3600) })
  return new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
}

export function clock(iso: string): string {
  const d = new Date(iso)
  if (getLang() === 'bn') {
    // the way people say it: দুপুর ২:০৫, not PM
    const h = d.getHours()
    const part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত'
    return `${part} ${num(`${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`)}`
  }
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) // 2:05 PM, as people here say it
}

/** Monday to Sunday as one letter each: M T W ... or সো ম বু ... (1 Jan 2024 was a Monday) */
export const dayLetters = () =>
  [1, 2, 3, 4, 5, 6, 7].map((d) => new Date(2024, 0, d).toLocaleDateString(locale(), { weekday: 'narrow' }))

export function plural(n: number, word: string): string {
  if (getLang() === 'bn') {
    // Bangla has no plural s, but a counter: ৩টি পোস্ট, ৩ জন সদস্য. bn.ts keeps those under '#word'.
    const counted = t('#' + word)
    return num(n) + (counted[0] === '#' ? ' ' + t(word) : counted)
  }
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase()
}

export function averageRating(sum: number, count: number): string | null {
  return count > 0 ? (sum / count).toFixed(1) : null
}
