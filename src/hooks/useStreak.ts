// My helping streak: the days I earned credits by helping (last 60 days), summed up by
// streakSummary. Reloads when my balance changes (a help or a bonus just landed).
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useSession } from './useSession'
import { dhakaDay, streakSummary, type StreakSummary } from '../lib/streak'

export function useStreak(): StreakSummary | null {
  const { session, profile } = useSession()
  const [summary, setSummary] = useState<StreakSummary | null>(null)
  const me = session?.user.id

  useEffect(() => {
    if (!me) return
    let alive = true
    const since = new Date(Date.now() - 60 * 86400_000).toISOString()
    void supabase
      .from('credit_ledger')
      .select('created_at')
      .eq('user_id', me)
      .eq('kind', 'earn')
      .gte('created_at', since)
      .then(({ data }) => {
        if (!alive) return
        const days = (data ?? []).map((r) => dhakaDay(r.created_at))
        setSummary(streakSummary(days, dhakaDay()))
      })
    return () => {
      alive = false
    }
  }, [me, profile?.credits])

  return summary
}
