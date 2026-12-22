// "Typing…" and "Seen", for any chat. Typing travels between the phones only (a Realtime broadcast, locked with
// the chat key like the call signals) and is never stored. "Seen" is one time per person (tour_members.last_read_at).
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { chatsChanged } from '../../lib/chats'
import type { TourLock } from '../../lib/e2ee'

type Note = { k: 'typing' | 'seen' | 'sent'; u: string }

export function useChatLive(tourId: string, me: string, lock: TourLock | null, newest: string | undefined) {
  const ready = Boolean(lock?.version) // a new phone gets its key a moment later: "seen" is said again then
  const [reads, setReads] = useState<Record<string, string>>({}) // person -> when they last looked
  const [typing, setTyping] = useState<Record<string, number>>({}) // person -> when it runs out
  const ch = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const last = useRef(0)

  const say = useCallback(
    async (k: Note['k']) => {
      if (!lock?.version || !ch.current) return
      const c = await lock.encrypt({ t: JSON.stringify({ k, u: me } satisfies Note) })
      await ch.current?.send({ type: 'broadcast', event: 'n', payload: { c } })
    },
    [lock, me],
  )

  useEffect(() => {
    void supabase.from('tour_members').select('user_id, last_read_at').eq('tour_id', tourId)
      .then(({ data }) => setReads((r) => ({ ...r, ...Object.fromEntries((data ?? []).map((m) => [m.user_id, m.last_read_at])) })))
  }, [tourId])

  useEffect(() => {
    if (!lock) return
    const c = supabase.channel(`chat-live:${tourId}`, { config: { broadcast: { self: false } } })
    c.on('broadcast', { event: 'n' }, async ({ payload }) => {
      const o = typeof payload?.c === 'string' ? await lock.decrypt(payload.c) : null
      if (!o) return // not from someone in this chat
      let n: Note
      try {
        n = JSON.parse(o.t)
      } catch {
        return
      }
      if (typeof n?.u !== 'string' || n.u === me) return
      if (n.k === 'seen') setReads((r) => ({ ...r, [n.u]: new Date().toISOString() }))
      setTyping((x) => ({ ...x, [n.u]: n.k === 'typing' ? Date.now() + 4500 : 0 }))
    }).subscribe()
    ch.current = c
    return () => {
      ch.current = null
      void supabase.removeChannel(c)
    }
  }, [tourId, me, lock])

  // someone who stopped typing without sending
  useEffect(() => {
    const until = Math.max(0, ...Object.values(typing))
    if (until < Date.now()) return
    const t = window.setTimeout(() => setTyping((x) => ({ ...x })), until - Date.now() + 50)
    return () => window.clearTimeout(t)
  }, [typing])

  // I have the chat in front of me: everything so far is read
  useEffect(() => {
    const read = () => {
      if (document.visibilityState !== 'visible') return
      void supabase.rpc('mark_chat_read', { p_tour: tourId }).then(() => {
        chatsChanged()
        void say('seen')
      })
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [tourId, newest, say, ready])

  return {
    reads,
    typing: Object.keys(typing).filter((u) => typing[u] > Date.now()),
    /** called on every key; says it at most every 3 seconds */
    iType: () => {
      if (Date.now() - last.current < 3000) return
      last.current = Date.now()
      void say('typing')
    },
    /** my message is out: the others stop showing "typing" */
    iSent: () => {
      last.current = 0
      void say('sent')
    },
  }
}
