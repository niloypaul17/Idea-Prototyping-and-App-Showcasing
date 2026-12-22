// Checks for the sign-up, sign-in, password and profile forms. Each returns '' when the value is fine,
// otherwise one plain sentence that says what is wrong and how to fix it (shown under the field).
// The database repeats the same rules (save_private_profile), so a changed app can't skip them.

import { t } from './i18n.ts'

export const TERMS_VERSION = '2026-12-07'

export function checkName(v: string): string {
  const s = v.trim().replace(/\s+/g, ' ')
  if (!s) return 'Write your full name.'
  if (s.length < 2) return 'Your name is too short. Write at least 2 letters.'
  if (s.length > 60) return 'Your name is too long. Keep it under 60 characters.'
  if (/[<>{}]/.test(s)) return 'Remove the symbols < > { } from your name.'
  if (/\d/.test(s)) return 'A name has no numbers. Remove them.'
  if (!/\p{L}/u.test(s)) return 'Write your name with letters.'
  return ''
}

export function checkEmail(v: string): string {
  const s = v.trim()
  if (!s) return 'Write your email address.'
  if (/\s/.test(s)) return 'An email address has no spaces. Remove them.'
  if (!s.includes('@')) return 'An email needs an @, like name@gmail.com.'
  const [user, domain = ''] = s.split('@')
  if (!user) return 'Write the part before the @, like name@gmail.com.'
  if (!domain.includes('.')) return 'The part after @ needs a dot, like gmail.com.'
  if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(s)) return 'This email looks wrong. Check it, like name@gmail.com.'
  if (s.length > 254) return 'This email is too long.'
  return ''
}

/** Age in whole years on `today` (both yyyy-mm-dd). */
export function ageOn(birth: string, today: string): number {
  const [by, bm, bd] = birth.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  let age = ty - by
  if (tm < bm || (tm === bm && td < bd)) age--
  return age
}

export function todayIso(d = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

/** Minimum age: 13 (no law asks for 18 for an app like this; Google accounts in Bangladesh need 13). */
export const MIN_AGE = 13

export function checkBirthDate(v: string, today = todayIso()): string {
  if (!v) return 'Type a real date of birth: day, month and year.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Write the date as day, month and year.'
  const d = new Date(v + 'T00:00:00')
  if (Number.isNaN(d.getTime()) || todayIso(d) !== v) return 'This date does not exist. Check the day and month.'
  if (v > today) return 'This date is in the future. Pick the day you were born.'
  if (v < '1900-01-01') return 'This date is too far back. Check the year.'
  if (ageOn(v, today) < MIN_AGE) return t('You must be at least {MIN_AGE} years old to use Haatmilao.', { MIN_AGE })
  return ''
}

// Bangladeshi mobile numbers: +880, then 1, then the operator digit 3 to 9, then 8 digits.
// 013 and 017 Grameenphone, 014 and 019 Banglalink, 015 Teletalk, 016 Airtel, 018 Robi.
export const OPERATORS: Record<string, string> = {
  '3': 'Grameenphone',
  '7': 'Grameenphone',
  '4': 'Banglalink',
  '9': 'Banglalink',
  '5': 'Teletalk',
  '6': 'Airtel',
  '8': 'Robi',
}

/** The 10 digits after +880 from whatever was typed (spaces, dashes, a leading 0 or 880). */
export function phoneDigits(v: string): string {
  let d = v.replace(/\D/g, '')
  if (d.startsWith('880')) d = d.slice(3)
  if (d.startsWith('0')) d = d.slice(1)
  return d.slice(0, 10)
}

export function checkPhone(digits: string): string {
  if (!digits) return 'Write your mobile number.'
  if (/\D/.test(digits)) return 'Use digits only.'
  if (digits[0] !== '1') return 'Bangladeshi mobile numbers start with 1 after +880, like 17XXXXXXXX.'
  if (digits.length > 1 && !OPERATORS[digits[1]])
    return t('{start} is not a mobile operator. Use 13, 14, 15, 16, 17, 18 or 19.', { start: `1${digits[1]}` })
  if (digits.length < 10) return digits.length === 9 ? t('Add 1 more digit: the number has 10 digits after +880.') : t('Add {n} more digits: the number has 10 digits after +880.', { n: 10 - digits.length })
  return ''
}

export const fullPhone = (digits: string) => '+880' + digits

export interface PasswordRules {
  length: boolean
  number: boolean
  symbol: boolean
  upper: boolean
  lower: boolean
}
export function passwordRules(p: string): PasswordRules {
  return {
    length: p.length >= 8,
    number: /\d/.test(p),
    symbol: /[^A-Za-z0-9\s]/.test(p),
    upper: /[A-Z]/.test(p),
    lower: /[a-z]/.test(p),
  }
}

/** weak / moderate / strong; only strong passwords are accepted. */
export function passwordStrength(p: string): { level: 'empty' | 'weak' | 'moderate' | 'strong'; score: number } {
  if (!p) return { level: 'empty', score: 0 }
  const r = passwordRules(p)
  const met = [r.length, r.number, r.symbol, r.upper, r.lower].filter(Boolean).length
  let score = met / 5
  if (p.length >= 12) score = Math.min(1, score + 0.1)
  if (met === 5) return { level: 'strong', score: 1 }
  return { level: met >= 3 ? 'moderate' : 'weak', score: Math.min(0.85, score) }
}

export function checkPassword(p: string): string {
  if (!p) return 'Choose a password.'
  const r = passwordRules(p)
  const missing: string[] = []
  if (!r.length) missing.push(p.length === 7 ? t('1 more character') : t('{n} more characters', { n: 8 - p.length }))
  if (!r.upper) missing.push(t('a capital letter'))
  if (!r.lower) missing.push(t('a small letter'))
  if (!r.number) missing.push(t('a number'))
  if (!r.symbol) missing.push(t('a symbol like ! @ # or ?'))
  if (missing.length === 0) return ''
  return t('Add {what}.', { what: missing.join(', ').replace(/, ([^,]*)$/, ` ${t('and')} $1`) })
}

export function checkConfirm(p: string, c: string): string {
  if (!c) return 'Type the same password again.'
  if (p !== c) return 'The two passwords are different. Type the same one twice.'
  return ''
}

/** City is optional (owner, 7 Dec); when typed, it must be one from the list. */
export function checkCity(v: string, cities: string[]): string {
  if (!v.trim()) return ''
  if (!cities.includes(v)) return 'Pick your city from the list. Start typing to find it.'
  return ''
}

export function checkCode(v: string): string {
  if (!/^\d{6}$/.test(v)) return 'The code has 6 digits.'
  return ''
}

/** Text from people: trimmed, no control characters, no angle brackets. */
export function cleanText(v: string, max: number): string {
  return v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, max)
}
