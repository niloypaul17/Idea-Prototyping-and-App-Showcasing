import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// True only when .env.local holds real values, not the placeholders from .env.example.
export const isSupabaseConfigured =
  Boolean(url && anonKey) && !url.includes('your-project-ref')

export const supabase = isSupabaseConfigured ? createClient(url, anonKey) : null
