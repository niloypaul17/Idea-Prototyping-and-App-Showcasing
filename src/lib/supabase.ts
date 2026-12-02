import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// True only when .env.local holds real values, not the placeholders from .env.example.
export const isSupabaseConfigured = Boolean(url && anonKey) && !url.includes('your-project-ref')

// One shared client for the whole app. The publishable key is safe in the browser:
// Row Level Security in the database decides what each signed-in user may read or change.
export const supabase = createClient(
  isSupabaseConfigured ? url : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? anonKey : 'placeholder',
)

// Supabase errors carry a readable message (our SQL functions raise friendly ones).
export function errorText(error: unknown): string {
  if (!error) return ''
  if (typeof error === 'string') return error
  if (typeof error === 'object' && 'message' in error) return String(error.message)
  return 'Something went wrong. Try again.'
}
