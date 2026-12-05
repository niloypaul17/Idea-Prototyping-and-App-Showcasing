// My streak (one streak for helping and games): the days I earned credits by helping and the days I won
// a daily game (last 90 days, enough for the 12-week grid on the Credits page), summed up by
// streakSummary. Reloads when my balance changes, or after a game (useGames calls refreshStreak).
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useSession } from './useSession'
import { dhakaDay, streakSummary, type StreakSummary } from '../lib/streak'

export type Streak = StreakSummary & { helpDays: string[]; gameDays: string[]; today: string }

// a game was just played: every streak on screen loads again
const REFRESH = 'hm-streak-refresh'
export const refreshStreak = () => window.dispatchEvent(new Event(REFRESH))

export function useStreak(): Streak | null {
  const { session, profile } = useSession()
  const [summary, setSummary] = useState<Streak | null>(null)
  const me = session?.user.id
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const on = () => setTick((n) => n + 1)
    window.addEventListener(REFRESH, on)
    return () => window.removeEventListener(REFRESH, on)
  }, [])

  useEffect(() => {
    if (!me) return
    let alive = true
    const since = new Date(Date.now() - 90 * 86400_000).toISOString()
    void Promise.all([
      supabase
        .from('credit_ledger')
        .select('created_at')
        .eq('user_id', me)
        .eq('kind', 'earn')
        .gte('created_at', since),
      supabase
        .from('game_plays')
        .select('day')
        .eq('user_id', me)
        .eq('won', true)
        .gte('day', dhakaDay(since)),
    ]).then(([earned, won]) => {
      if (!alive) return
      const helpDays = (earned.data ?? []).map((r) => dhakaDay(r.created_at))
      const gameDays = (won.data ?? []).map((r) => r.day as string)
      const today = dhakaDay()
      setSummary({ ...streakSummary(helpDays, today, gameDays), helpDays, gameDays, today })
    })
    return () => {
      alive = false
    }
  }, [me, profile?.credits, tick])

  return summary
}
