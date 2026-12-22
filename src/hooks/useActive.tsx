// "Active now" data, loaded once in the app layout (ActiveProvider in AppShell) and shared, so the
// top bar badge, the sidebar and Home don't each ask the database. Reloads when you change screen,
// come back to the tab, or your credits change (a help just moved on). What to show: src/lib/active.ts.
// `fresh` = something is there you haven't seen on the Active now screen yet (the top bar dot flashes);
// what you saw is kept on this device only (localStorage), per account.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLocation as useRoute } from 'react-router'
import { supabase } from '../lib/supabase'
import { useSession } from './useSession'
import { buildActive, hasUnseen, markSeen, type ActiveItem } from '../lib/active'
import { dhakaToday } from '../lib/tours'

type Active = { items: ActiveItem[] | null; fresh: boolean } // items null = still loading
const ActiveContext = createContext<Active>({ items: null, fresh: false })
const seenKey = (me: string) => `haatmilao.activeSeen.${me}`
function readSeen(me: string | undefined): string[] {
  try {
    return me ? (JSON.parse(localStorage.getItem(seenKey(me)) ?? '[]') as string[]) : []
  } catch {
    return []
  }
}

export function ActiveProvider({ children }: { children: ReactNode }) {
  const { session, profile } = useSession()
  const { pathname } = useRoute()
  const me = session?.user.id
  const [items, setItems] = useState<ActiveItem[] | null>(null)
  const [focusTick, setFocusTick] = useState(0)
  const [seen, setSeen] = useState<string[]>(() => readSeen(me))

  // on the Active now screen everything listed counts as seen
  useEffect(() => {
    if (!me || !items || pathname !== '/active') return
    const ids = markSeen(items)
    localStorage.setItem(seenKey(me), JSON.stringify(ids))
    setSeen(ids)
  }, [me, items, pathname])

  // coming back to the tab: check again
  useEffect(() => {
    const onFocus = () => setFocusTick((n) => n + 1)
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  useEffect(() => {
    if (!me) return
    let alive = true
    const today = dhakaToday()
    void Promise.all([
      supabase
        .from('posts')
        .select('id, title, type, status, author_id, requester_id, helper_id, expires_at')
        .or(`author_id.eq.${me},helper_id.eq.${me},requester_id.eq.${me}`)
        .in('status', ['open', 'matched'])
        .limit(30),
      supabase
        .from('relay_hops')
        .select('id, post_id, status, drop_label')
        .eq('carrier_id', me)
        .in('status', ['asked', 'accepted', 'carrying']),
      // only tours I'm in are visible to me (row level security)
      supabase
        .from('tours')
        .select('id, title, start_date, end_date, status')
        .neq('event_type', 'direct')
        .eq('status', 'planning')
        .gte('end_date', today),
    ]).then(([posts, hops, tours]) => {
      if (!alive) return
      setItems(
        buildActive({
          me,
          today,
          now: new Date(),
          posts: posts.data ?? [],
          hops: hops.data ?? [],
          tours: tours.data ?? [],
        }),
      )
    })
    return () => {
      alive = false
    }
  }, [me, pathname, profile?.credits, focusTick])

  const fresh = pathname !== '/active' && hasUnseen(items, seen)
  return <ActiveContext.Provider value={{ items, fresh }}>{children}</ActiveContext.Provider>
}

/** The "Active now" list (null while loading) and how many things are going on. */
export function useActive() {
  const { items, fresh } = useContext(ActiveContext)
  return { items, fresh, count: items?.length ?? 0 }
}
