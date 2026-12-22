import { createClient } from '@supabase/supabase-js'
import { t } from './i18n'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// True only when .env.local holds real values, not the placeholders from .env.example.
export const isSupabaseConfigured = Boolean(url && anonKey) && !url.includes('your-project-ref')

// One shared client for the whole app. The publishable key is safe in the browser:
// Row Level Security in the database decides what each signed-in user may read or change.
export const supabase = createClient(
  isSupabaseConfigured ? url : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? anonKey : 'placeholder',
  {
    auth: {
      // Stay signed in: the session is kept in this browser (localStorage) and its token renewed
      // in the background, so people stay logged in on phone and laptop until they press Sign out.
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true, // finish Google sign-in when it returns to the app
    },
  },
)

// The public part of a profile: what anyone signed in may read about someone. The credit balance is
// private (database column permissions), so never select '*' from profiles; my own balance comes
// from rpc('my_credits').
export const PUBLIC_PROFILE =
  'id, full_name, bio, skills, verified, helps_given, rating_sum, rating_count, created_at, avatar'

// Supabase errors carry a readable message (our SQL functions raise friendly ones).
export function errorText(error: unknown): string {
  if (!error) return ''
  if (typeof error === 'string') return t(error)
  // database messages still say "circle"; the app calls it a community
  if (typeof error === 'object' && 'message' in error) return t(String(error.message).replace(/\bcircles\b/gi, (m) => (m[0] === 'C' ? 'Communities' : 'communities')).replace(/\bcircle\b/gi, (m) => (m[0] === 'C' ? 'Community' : 'community')))
  return t('Something went wrong. Try again.')
}
