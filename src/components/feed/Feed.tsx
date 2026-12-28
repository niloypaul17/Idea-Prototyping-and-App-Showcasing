// The feed on Home: "What's on your mind?", a switch (handshakes, people I follow, everything I may see) and the posts,
// newest first, ten at a time. The switcher in the bar (one community, or All) limits all three (owner, 27 Dec).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Clapperboard, PenLine, Play, RotateCw, Trophy, Users } from 'lucide-react'
import { useSession } from '../../hooks/useSession'
import { loadFeed, type FeedRow, type Scope } from '../../lib/feed'
import { addMyPost, useMyPosts } from '../../lib/posting'
import { errorText } from '../../lib/supabase'
import { Avatar, EmptyState, LoadFailed, Spinner } from '../ui'
import { ErrorBoundary } from '../ErrorBoundary'
import { Windowed } from '../Windowed'
import { keep, kept } from '../../lib/kept'
import { Composer } from './Composer'
import { PostCard } from './PostCard'
import { Stories } from './Stories'
import { ShowAll } from '../CommunityPick'
import { PullRefresh, refreshHome } from '../PullRefresh'
import { t } from '../../lib/i18n'

const GAME_STARTS = [
  ['Find players', 'Looking for players. Game: \nWhen: \n#teamup', Users],
  ['My score', 'New score: \n#highscore', Trophy],
  ['Clip', 'Watch this. \n#clip', Clapperboard],
] as const

export function Feed() {
  const { session, profile, chosen } = useSession()
  const me = session?.user.id ?? ''
  const [scope, setView] = useState<Scope>('public')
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
    if (!wantsPost) return
    setComposing('')
    setParams({}, { replace: true })
  }, [wantsPost, setParams])

  const circleId = chosen?.id ?? null
  const gaming = chosen?.kind === 'game'
  const place = `feed:${scope}:${circleId ?? ''}`

  const first = useCallback(async () => {
    setError('')
    try {
      const page = await loadFeed(scope, circleId)
      setRows(page)
      setMore(page.length === 10)
      keep(me, place, page)
    } catch (e) {
      setError(errorText(e))
      setRows((r) => r ?? [])
    }
  }, [scope, circleId, me, place])

  useEffect(() => {
    setRows(kept(me, place)) // what was here last time, until the new posts are in
    setMore(false)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void first()
  }, [first, me, place])

  useMyPosts(
    useCallback((id: string, story: boolean) => void (!story && addMyPost(id, setRows, (r) => scope === 'public' && (!circleId || r.circle_id === circleId))), [scope, circleId]),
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
      <ErrorBoundary part="stories"><Stories round={round} /></ErrorBoundary>
      <div className="glass-strong flex items-center gap-2 rounded-[14px] p-1.5">
        <Avatar name={profile?.full_name ?? ''} photo={profile?.avatar} size={36} />
        <button type="button" onClick={() => setComposing('')} className="glass-lite flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[10px] px-3 text-left text-[15px] text-ink-700">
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

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="flex items-center gap-1 text-[19px] font-semibold text-ink-950">
          {t('Feed')}
          <button type="button" onClick={refreshHome} aria-label={t('Refresh the feed')} title={t('Refresh the feed')} className="grid size-11 place-items-center rounded-[12px] text-ink-700 hover:bg-ink-100">
            <RotateCw key={round} size={18} className={round ? 'spin-once' : ''} aria-hidden />
          </button>
        </h2>
        <div role="radiogroup" aria-label={t('Which feed')} className="grid w-full grid-cols-3 gap-1 rounded-[12px] bg-ink-100/70 p-1 md:ml-auto md:w-[430px]">
          {([['handshake', t('Handshakes')], ['following', t('Following')], ['public', t('Public')]] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={scope === id}
              onClick={() => setView(id)}
              className={`h-11 truncate rounded-[9px] px-2 text-sm font-medium transition-colors ${scope === id ? 'bg-surface text-ink-950 shadow-[0_1px_3px_rgb(0_0_0/0.15)]' : 'text-ink-700 hover:text-ink-950'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 space-y-3">
        {error && <LoadFailed error={error} again={() => void first()} />}
        {rows === null ? (
          <Spinner label={t('Loading the feed')} rows={2} shape="post" />
        ) : rows.length === 0 && !error ? (
          <EmptyState title={t('No posts yet')}>
            {scope === 'handshake'
              ? t('Posts of people you shook hands with show up here.')
              : scope === 'following'
                ? t('Posts of people you follow show up here. Find people with the search button at the top.')
                : chosen
                  ? t('Be the first to post something in {name}.', { name: chosen.name })
                  : t('Be the first to post something.')}
            <ShowAll />
          </EmptyState>
        ) : (
          rows.map((r) => <Windowed key={r.id}><ErrorBoundary part={r.id}><PostCard post={r} me={me} onGone={(id) => setRows((l) => (l ?? []).filter((x) => x.id !== id))} /></ErrorBoundary></Windowed>)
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

      {composing !== null && <Composer start={composing} game={gaming} me={me} onClose={() => setComposing(null)} />}
    </section>
  )
}
