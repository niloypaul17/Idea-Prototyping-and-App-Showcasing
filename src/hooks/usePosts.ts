import { useCallback, useEffect, useState } from 'react'
import { supabase, errorText } from '../lib/supabase'
import type { Post } from '../types'

// Open posts in a circle, kept live with Supabase Realtime:
// a new post, an accept or a cancel elsewhere updates this list within a second.
export function useOpenPosts(circleId: string | undefined) {
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!circleId) return
    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('circle_id', circleId)
      .eq('status', 'open')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(100)
    setError(error ? errorText(error) : '')
    if (data) setPosts(data) // after a lost line the last list stays
    setLoading(false)
  }, [circleId])

  useEffect(() => {
    if (!circleId) return
    void load()
    const channel = supabase
      .channel(`posts:${circleId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'posts', filter: `circle_id=eq.${circleId}` },
        () => void load(),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [circleId, load])

  return { posts, loading, error, reload: load }
}
