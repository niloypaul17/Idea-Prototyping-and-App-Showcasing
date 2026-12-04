// Main admin calls that need the server: banning goes through the admin-ban Edge Function
// (it needs the Supabase server key, which never reaches the browser).
import { supabase } from './supabase'

// Ban or unban a person. Returns the function's own message when it refuses
// ("Admins only", "Main admins can't be banned", ...).
export async function banUser(
  userId: string,
  banned: boolean,
  reason = '',
): Promise<{ error: string | null }> {
  const { error } = await supabase.functions.invoke('admin-ban', {
    body: { user_id: userId, banned, reason },
  })
  if (!error) return { error: null }
  // supabase-js keeps the response in error.context; its JSON says why
  const res = (error as { context?: Response }).context
  const body = res && typeof res.json === 'function' ? await res.json().catch(() => null) : null
  return { error: (body as { error?: string } | null)?.error ?? 'Could not update the account. Try again.' }
}
