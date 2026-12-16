// The feed on Home: "What's on your mind?", a menu to switch the feed (a community, people I follow, public),
// and the posts, newest first, ten at a time.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { PenLine } from 'lucide-react'
import { useSession } from '../../hooks/useSession'
import { loadFeed, type FeedRow, type Scope } from '../../lib/feed'
import { errorText } from '../../lib/supabase'
import { Avatar, EmptyState, Notice, Spinner } from '../ui'
import { Composer } from './Composer'
import { PostCard } from './PostCard'
import { Stories } from './Stories'

export function Feed() {
  const { session, profile, circle, circles } = useSession()
  const me = session?.user.id ?? ''
  // 'c:<community id>' | 'following' | 'public'
  const [view, setView] = useState('')
  const [rows, setRows] = useState<FeedRow[] | null>(null)
  const [more, setMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [composing, setComposing] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  const current = view || (circle ? `c:${circle.id}` : 'public')
  const scope: Scope = current.startsWith('c:') ? 'community' : (current as Scope)
  const circleId = current.startsWith('c:') ? current.slice(2) : null
  const circleName = circles.find((c) => c.id === (circleId ?? circle?.id))?.name ?? circle?.name ?? 'your community'

  const first = useCallback(async () => {
    setError('')
    try {
      const page = await loadFeed(scope, circleId)
      setRows(page)
      setMore(page.length === 10)
    } catch (e) {
      setError(errorText(e))
      setRows([])
    }
  }, [scope, circleId])

  useEffect(() => {
    setRows(null)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void first()
  }, [first])

  const next = useCallback(async () => {
    if (!rows?.length || loadingMore) return
    setLoadingMore(true)
    try {
      const page = await loadFeed(scope, circleId, rows[rows.length - 1].created_at)
      setRows((r) => [...(r ?? []), ...page])
      setMore(page.length === 10)
    } catch (e) {
      setError(errorText(e))
    }
    setLoadingMore(false)
  }, [rows, loadingMore, scope, circleId])

  // load the next page when the end of the list scrolls into view
  useEffect(() => {
    const el = end.current
    if (!el || !more) return
    const o = new IntersectionObserver((e) => e[0].isIntersecting && void next(), { rootMargin: '400px' })
    o.observe(el)
    return () => o.disconnect()
  }, [more, next])

  return (
    <section aria-label="Community feed" className="mt-5">
      <Stories />
      <div className="glass-strong flex items-center gap-2 rounded-[14px] p-1.5">
        <Avatar name={profile?.full_name ?? ''} photo={profile?.avatar} size={30} />
        <button type="button" onClick={() => circle && setComposing(true)} disabled={!circle} className="glass-lite flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] px-2.5 text-left text-[13px] text-ink-700">
          <PenLine size={14} aria-hidden className="shrink-0" /> <span className="truncate">What&apos;s on your mind?</span>
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-ink-950">Feed</h2>
        <label className="min-w-0">
          <span className="sr-only">Which feed</span>
          <select value={current} onChange={(e) => setView(e.target.value)} className="h-10 max-w-[230px] truncate rounded-[10px] border border-ink-300 bg-surface px-2 text-sm font-medium text-ink-950">
            {circles.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}
            <option value="following">Handshakes and following</option>
            <option value="public">Public</option>
          </select>
        </label>
      </div>

      <div className="mt-3 space-y-3">
        {error && <Notice>{error}</Notice>}
        {rows === null ? (
          <Spinner label="Loading the feed" rows={2} />
        ) : rows.length === 0 && !error ? (
          <EmptyState title="No posts yet">
            {scope === 'following' ? (
              <>People you follow or shake hands with will show up here. Find people with the search button at the top.</>
            ) : (
              <>Be the first to post something for {scope === 'public' ? 'everyone' : circleName}.</>
            )}
          </EmptyState>
        ) : (
          rows.map((r) => <PostCard key={r.id} post={r} me={me} onGone={(id) => setRows((l) => (l ?? []).filter((x) => x.id !== id))} />)
        )}
        {more && (
          <div ref={end} className="py-2 text-center">
            <button type="button" onClick={() => void next()} disabled={loadingMore} className="btn-glass h-11 px-5 text-sm">
              {loadingMore ? 'Loading…' : 'Show more'}
            </button>
          </div>
        )}
        <p className="px-1 text-center text-xs text-ink-700">
          Posts are checked by Haatmilao AI before others see them. See something wrong? Use the ⋯ menu to report it.{' '}
          <Link to="/terms" className="underline">Rules</Link>
        </p>
      </div>

      {composing && circle && <Composer circle={circleId ?? circle.id} circleName={circleName} me={me} onClose={() => setComposing(false)} onPosted={() => void first()} />}
    </section>
  )
}
