// My games summary (streak, points, today's plays, badges), loaded once per screen; reload() after a play.
import { useCallback, useEffect, useState } from 'react'
import { useSession } from './useSession'
import { loadSummary, type GameSummary } from '../lib/games'
import { refreshStreak } from './useStreak'

// the one streak is also shown by useStreak (sidebar, Home): tell it to reload when a win changed it
let lastStreak = -1

export function useGames() {
  const { session } = useSession()
  const me = session?.user.id
  const [summary, setSummary] = useState<GameSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    if (!me) return
    loadSummary()
      .then((s) => {
        setSummary(s)
        setError(null)
        if (s && s.streak !== lastStreak) {
          if (lastStreak !== -1) refreshStreak()
          lastStreak = s.streak
        }
      })
      .catch(() => setError('Could not load your games. Check your connection.'))
  }, [me])

  useEffect(() => {
    reload()
  }, [reload])

  return { summary, error, reload }
}
