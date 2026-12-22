// Small text helpers used across screens.
import { locale, t } from './i18n.ts'

export function timeAgo(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return t('just now')
  if (s < 3600) return t('{n} min ago', { n: Math.floor(s / 60) })
  if (s < 86400) return t('{n} h ago', { n: Math.floor(s / 3600) })
  return new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
}

export function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
}

/** Monday to Sunday as one letter each: M T W ... or সো ম বু ... (1 Jan 2024 was a Monday) */
export const dayLetters = () =>
  [1, 2, 3, 4, 5, 6, 7].map((d) => new Date(2024, 0, d).toLocaleDateString(locale(), { weekday: 'narrow' }))

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase()
}

export function averageRating(sum: number, count: number): string | null {
  return count > 0 ? (sum / count).toFixed(1) : null
}
