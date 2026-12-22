// Main admin calls that need the server: deactivate, reactivate and remove go through the admin-ban
// Edge Function (it needs the Supabase server key, which never reaches the browser).
import { dbText } from './dbText'
import { supabase } from './supabase'

export type AccountAction = 'deactivate' | 'reactivate' | 'remove'

// Returns the function's own message when it refuses ("Admins only", "Main admins can't be ...").
export async function accountAction(
  userId: string,
  action: AccountAction,
  reason = '',
): Promise<{ error: string | null }> {
  const { error } = await supabase.functions.invoke('admin-ban', {
    body: { user_id: userId, action, reason },
  })
  if (!error) return { error: null }
  const res = (error as { context?: Response }).context
  const body = res && typeof res.json === 'function' ? await res.json().catch(() => null) : null
  return { error: dbText((body as { error?: string } | null)?.error ?? 'Could not update the account. Try again.') }
}

/** Kept for older screens: ban = deactivate, unban = reactivate. */
export const banUser = (userId: string, banned: boolean, reason = '') =>
  accountAction(userId, banned ? 'deactivate' : 'reactivate', reason)
