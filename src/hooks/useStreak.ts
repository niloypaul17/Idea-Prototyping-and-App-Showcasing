// My helping streak: the days I earned credits by helping (last 90 days, enough for the 12-week grid
// on the Credits page), summed up by streakSummary. Reloads when my balance changes (a help or a
// bonus just landed).
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useSession } from './useSession'
import { dhakaDay, streakSummary, type StreakSummary } from '../lib/streak'

export type Streak = StreakSummary & { helpDays: string[]; today: string }

export function useStreak(): Streak | null {
  const { session, profile } = useSession()
  const [summary, setSummary] = useState<Streak | null>(null)
  const me = session?.user.id

  useEffect(() => {
    if (!me) return
    let alive = true
    const since = new Date(Date.now() - 90 * 86400_000).toISOString()
    void supabase
      .from('credit_ledger')
      .select('created_at')
      .eq('user_id', me)
      .eq('kind', 'earn')
      .gte('created_at', since)
      .then(({ data }) => {
        if (!alive) return
        const helpDays = (data ?? []).map((r) => dhakaDay(r.created_at))
        const today = dhakaDay()
        setSummary({ ...streakSummary(helpDays, today), helpDays, today })
      })
    return () => {
      alive = false
    }
  }, [me, profile?.credits])

  return summary
}
