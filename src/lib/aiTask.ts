// Small AI helpers, always started by a tap (never on page load). The server (ai-task) checks, limits
// and logs every call; if the AI is busy the screens fall back to doing it by hand.
import { dbText } from './dbText'
import { supabase } from './supabase'

export type TaskResult<T> = { ok: true; data: T } | { ok: false; message: string }

export async function aiTask<T>(task: 'thanks' | 'job_tip' | 'translate' | 'pick_community', args: Record<string, unknown>): Promise<TaskResult<T>> {
  const { data, error } = await supabase.functions.invoke('ai-task', { body: { task, ...args } })
  if (error) {
    let message = 'The AI is busy right now. Please try again in a minute.'
    try {
      const j = await (error as { context?: Response }).context?.json()
      if (j?.error) message = dbText(String(j.error))
    } catch {
      /* keep the default */
    }
    return { ok: false, message }
  }
  if (data?.blocked) return { ok: false, message: dbText(String(data.error ?? 'That text can not be sent to the AI.')) }
  if (data?.error) return { ok: false, message: dbText(String(data.error)) }
  return { ok: true, data: data as T }
}
