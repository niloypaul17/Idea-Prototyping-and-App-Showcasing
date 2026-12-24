// The feed on Home: "What's on your mind?", a menu to switch the feed (a community, people I follow, public),
// and the posts, newest first, ten at a time.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Clapperboard, PenLine, Play, RotateCw, Trophy, Users } from 'lucide-react'
import { useSession } from '../../hooks/useSession'
import { loadFeed, type FeedRow, type Scope } from '../../lib/feed'
import { addMyPost, useMyPosts } from '../../lib/posting'
import { errorText } from '../../lib/supabase'
import { Avatar, EmptyState, Notice, Spinner } from '../ui'
import { Composer } from './Composer'
import { PostCard } from './PostCard'
import { Stories } from './Stories'
import { PullRefresh, refreshHome } from '../PullRefresh'
import { t } from '../../lib/i18n'

const GAME_STARTS = [
  ['Find players', 'Looking for players. Game: \nWhen: \n#teamup', Users],
  ['My score', 'New score: \n#highscore', Trophy],
  ['Clip', 'Watch this. \n#clip', Clapperboard],
] as const

export function Feed() {
  const { session, profile, circle, circles } = useSession()
  const me = session?.user.id ?? ''
  // 'c:<community id>' | 'following' | 'public'
  const [view, setView] = useState('')
  const [rows, setRows] = useState<FeedRow[] | null>(null)
  const [more, setMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [composing, setComposing] = useState<string | null>(null) // null: closed, else the words to start with
  const end = useRef<HTMLDivElement>(null)
  const [round, setRound] = useState(0) // how often it was loaded again: tells the stories to do the same
  // /?post=1 (Create > New post) opens the writing box
  const [params, setParams] = useSearchParams()
  const wantsPost = params.has('post')
  useEffect(() => {
    if (!wantsPost || !circle) return
    setComposing('')
    setParams({}, { replace: true })
  }, [wantsPost, circle, setParams])

  const current = view || (circle ? `c:${circle.id}` : 'public')
  const scope: Scope = current.startsWith('c:') ? 'community' : (current as Scope)
  const circleId = current.startsWith('c:') ? current.slice(2) : null
  const gaming = circles.find((c) => c.id === (circleId ?? circle?.id))?.kind === 'game'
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

  useMyPosts(
    useCallback((id: string, story: boolean) => void (!story && addMyPost(id, setRows, (r) => (scope === 'public' ? r.audience === 'public' : scope === 'community' && r.circle_id === circleId))), [scope, circleId]),
  )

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
    <section aria-label={t('Community feed')} className="mt-4">
      <PullRefresh
        onRefresh={() => {
          setRound((n) => n + 1)
          return first()
        }}
      />
      <Stories round={round} />
      <div className="glass-strong flex items-center gap-2 rounded-[14px] p-1.5">
        <Avatar name={profile?.full_name ?? ''} photo={profile?.avatar} size={36} />
        <button type="button" onClick={() => circle && setComposing('')} disabled={!circle} className="glass-lite flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[10px] px-3 text-left text-[15px] text-ink-700">
          <PenLine size={17} aria-hidden className="shrink-0" /> <span className="truncate">{gaming ? t('Share a score, a clip or find teammates') : t('What\'s on your mind?')}</span>
        </button>
      </div>

      {gaming && (
        // game communities: one tap to start the usual posts
        <div className="mt-2 flex gap-1.5 overflow-x-auto" aria-label={t('Start a gaming post')}>
          {GAME_STARTS.map(([label, text, Icon]) => (
            <button key={label} type="button" onClick={() => setComposing(text)} className="glass-lite flex h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-sm font-medium text-ink-950">
              <Icon size={14} aria-hidden className="text-accent-strong" /> {label}
            </button>
          ))}
          <Link to="/games/daily" className="glass-lite flex h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-sm font-medium text-ink-950">
            <Play size={14} aria-hidden className="text-accent-strong" /> {t('Play')}
          </Link>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1 text-[19px] font-semibold text-ink-950">
          {t('Feed')}
          <button type="button" onClick={refreshHome} aria-label={t('Refresh the feed')} title={t('Refresh the feed')} className="grid size-11 place-items-center rounded-[12px] text-ink-700 hover:bg-ink-100">
            <RotateCw key={round} size={18} className={round ? 'spin-once' : ''} aria-hidden />
          </button>
        </h2>
        <label className="min-w-0">
          <span className="sr-only">{t('Which feed')}</span>
          <select value={current} onChange={(e) => setView(e.target.value)} className="h-11 max-w-[210px] truncate rounded-[10px] border border-ink-300 bg-surface px-2 text-sm font-medium text-ink-950">
            {circles.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}
            <option value="following">{t('Handshakes and following')}</option>
            <option value="public">{t('Public')}</option>
          </select>
        </label>
      </div>

      <div className="mt-3 space-y-3">
        {error && <Notice>{error}</Notice>}
        {rows === null ? (
          <Spinner label={t('Loading the feed')} rows={2} shape="post" />
        ) : rows.length === 0 && !error ? (
          <EmptyState title={t('No posts yet')}>
            {scope === 'following' ? (
              <>{t('People you follow or shake hands with will show up here. Find people with the search button at the top.')}</>
            ) : (
              <>{t('Be the first to post something for')} {scope === 'public' ? t('everyone') : circleName}.</>
            )}
          </EmptyState>
        ) : (
          rows.map((r) => <PostCard key={r.id} post={r} me={me} onGone={(id) => setRows((l) => (l ?? []).filter((x) => x.id !== id))} />)
        )}
        {more && (
          <div ref={end} className="py-2 text-center">
            <button type="button" onClick={() => void next()} disabled={loadingMore} className="btn-glass h-11 px-5 text-sm">
              {loadingMore ? t('Loading…') : t('Show more')}
            </button>
          </div>
        )}
        <p className="px-1 text-center text-sm leading-5 text-ink-700">
          {t('A tick shows Haatmilao AI checked a post. See something wrong? Use the ⋯ menu to report it.')}{' '}
          <Link to="/terms" className="underline">{t('Rules')}</Link>
        </p>
      </div>

      {composing !== null && circle && <Composer start={composing} game={gaming} circle={circleId ?? circle.id} circleName={circleName} me={me} onClose={() => setComposing(null)} />}
    </section>
  )
}
