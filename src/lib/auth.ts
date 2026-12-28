// Sign-in, sign-up and password reset with Supabase Auth, with errors in plain words.
// Codes: Supabase emails a 6-digit code (5 minutes) for sign-up confirmation, password reset and
// email change; verifyOtp checks it. Google: a redirect to Google and back (works on every device).
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { RegistrationValues } from '../components/RegistrationForm'

/** Turn Supabase Auth errors into a sentence that says what to do. */
export function authError(error: unknown): string {
  const raw = typeof error === 'object' && error && 'message' in error ? String(error.message) : String(error ?? '')
  const m = raw.toLowerCase()
  if (m.includes('invalid login credentials'))
    return 'The email or password is wrong. Check both, or tap "Forgot password?".'
  if (m.includes('already registered') || m.includes('already been registered'))
    return 'An account with this email already exists. Sign in instead.'
  if (m.includes('expired') || m.includes('invalid') && m.includes('token'))
    return 'This code is wrong or has expired. Check it, or tap Resend.'
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes'))
    return 'Too many tries. Wait a minute, then try again.'
  if (m.includes('weak') || m.includes('password should'))
    return 'Choose a stronger password: 8+ characters with a capital letter, a number and a symbol.'
  if (m.includes('email not confirmed')) return 'Confirm your email first: enter the code we sent you.'
  if (m.includes('banned')) return 'This account is deactivated. Sign in to see why, or contact us.'
  if (m.includes('registration is closed') || m.includes('database error saving new user'))
    return 'Haatmilao is in testing and will be released soon. New accounts are closed for now. If you already have an account, sign in.'
  if (m.includes('signups not allowed') || m.includes('signup is disabled'))
    return 'New accounts are paused right now. Try again later.'
  if (m.includes('fetch') || m.includes('network')) return 'No connection. Check your internet and try again.'
  if (m.includes('same password') || m.includes('different from the old'))
    return 'Choose a password that is different from your old one.'
  return raw || 'Something went wrong. Try again.'
}

// ---------- which sign-in buttons to show (Google appears by itself once it is switched on) ----------
let providersCache: Promise<{ google: boolean }> | null = null
export function providers(): Promise<{ google: boolean }> {
  if (!providersCache) {
    const url = import.meta.env.VITE_SUPABASE_URL
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY
    providersCache = fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      .then((r) => r.json())
      .then((s) => ({ google: Boolean(s?.external?.google) }))
      .catch(() => ({ google: false }))
  }
  return providersCache
}

// ---------- email ----------
export async function signUpWithEmail(v: RegistrationValues) {
  const { data, error } = await supabase.auth.signUp({
    email: v.email,
    password: v.password,
    options: {
      emailRedirectTo: `${location.origin}/`,
      // copied into the private profile by the database when every value is valid
      data: {
        full_name: v.fullName,
        birth_date: v.birthDate,
        phone: v.phone,
        city: v.city,
        terms_version: v.termsVersion,
      },
    },
  })
  if (error) return { error: authError(error), session: null as Session | null, existing: false }
  // Supabase answers a sign-up for an email that already has an account with no identities
  const existing = (data.user?.identities?.length ?? 1) === 0
  if (existing) return { error: 'An account with this email already exists. Sign in instead.', session: null, existing }
  return { error: '', session: data.session, existing }
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
  if (error) {
    const unconfirmed = /email not confirmed/i.test(error.message)
    return { error: authError(error), unconfirmed, session: null as Session | null }
  }
  return { error: '', unconfirmed: false, session: data.session }
}

export async function verifyEmailCode(email: string, code: string, type: 'signup' | 'recovery' | 'email_change') {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type })
  return error ? authError(error) : ''
}

export async function resendSignupCode(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim().toLowerCase() })
  return error ? authError(error) : ''
}

/** Password reset: email a code (and a link, for mail apps that show links). */
export async function sendResetCode(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: `${location.origin}/reset-password`,
  })
  return error ? authError(error) : ''
}

export async function setNewPassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) return authError(error)
  // whoever is still signed in elsewhere with the old password is out
  await supabase.auth.signOut({ scope: 'others' }).catch(() => undefined)
  return ''
}

// ---------- the code for new Google accounts (components/EmailCodeGate.tsx) ----------
/** Email a 6-digit sign-in code to an account that already exists (never makes a new one). */
export async function sendEmailCode(email: string) {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { shouldCreateUser: false },
  })
  return error ? authError(error) : ''
}

/** Check the code (this signs in again by email), then let the database mark the email as checked. */
export async function confirmEmailCode(email: string, code: string) {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: 'email' })
  if (error) return authError(error)
  const { error: dbError } = await supabase.rpc('confirm_email_by_code')
  return dbError ? authError(dbError) : ''
}

// ---------- Google ----------
export const OAUTH_INTENT = 'hm-oauth-intent'

/** Off to Google; we come back to /login, which finishes the sign-in. */
export async function continueWithGoogle(intent: 'signin' | 'signup') {
  sessionStorage.setItem(OAUTH_INTENT, intent)
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${location.origin}/login?oauth=google`,
      queryParams: { prompt: 'select_account' },
    },
  })
  return error ? authError(error) : ''
}
