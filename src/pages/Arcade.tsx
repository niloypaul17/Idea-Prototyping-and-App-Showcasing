// Community games (/games): games people made, to play in the browser or download. Inspired by itch.io's
// browse page: a grid of cover cards, filtered by platform. The daily Haatmilao games are a small tab.
import { useSession } from '../hooks/useSession'
import { ShowAll } from '../components/CommunityPick'
import { CommunityTag } from '../components/CommunityTag'
import { useEffect, useMemo, useState, useCallback } from 'react'
import { Link } from 'react-router'
import { Gamepad2, Plus, Star } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { mediaUrl } from '../lib/gameHubApi'
import { PLATFORMS, platformLabel, rating, STATUS_LABEL, type HubGame } from '../lib/gameHub'
import { EmptyState, PageHeader, Spinner, LoadFailed } from '../components/ui'
import { t } from '../lib/i18n'

export function GameCard({ g }: { g: HubGame }) {
  const r = rating(g)
  return (
    <Link to={`/games/g/${g.id}`} className="block overflow-hidden rounded-[14px] border border-ink-900/10 bg-surface/70 transition hover:-translate-y-0.5">
      <div className="aspect-[16/10] bg-ink-100">
        {g.cover_path ? (
          <img src={mediaUrl(g.cover_path)} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-ink-500">
            <Gamepad2 size={32} strokeWidth={1.4} aria-hidden />
          </div>
        )}
      </div>
      <div className="space-y-1 p-3">
        <CommunityTag id={g.circle_id} />
        <p className="truncate text-[15px] font-semibold text-ink-950">{g.title}</p>
        {g.tagline && <p className="line-clamp-2 text-sm leading-5 text-ink-700">{g.tagline}</p>}
        <p className="flex items-center gap-2 pt-1 text-xs text-ink-500">
          <span className="truncate">{g.platforms.map(platformLabel).join(' · ')}</span>
          <span className="ml-auto flex shrink-0 items-center gap-0.5" aria-label={r ? t('{r} out of 5 stars from {rating_count} ratings', { r, rating_count: g.rating_count }) : t('No ratings yet')}>
            <Star size={12} strokeWidth={1.8} className="text-coral" fill={r ? "currentColor" : "none"} aria-hidden /> {r ? `${r} (${g.rating_count})` : t('No ratings')}
          </span>
        </p>
      </div>
    </Link>
  )
}

export default function Arcade() {
  const [games, setGames] = useState<HubGame[] | null>(null)
  const [mine, setMine] = useState<HubGame[]>([])
  const [platform, setPlatform] = useState('all')
  const [q, setQ] = useState('')
  const { chosen, session } = useSession()
  const me = session?.user.id ?? ''
  const communityId = chosen?.id

  const [error, setError] = useState('')
  const load = useCallback(() => {
    void supabase.from('hub_games').select('*').eq('status', 'approved').order('approved_at', { ascending: false }).limit(60)
      .then(({ data, error: e }) => {
        setError(e ? errorText(e) : '')
        setGames((l) => (e ? (l ?? []) : (data as HubGame[])))
      })
    void supabase.from('hub_games').select('*').eq('owner_id', me).order('updated_at', { ascending: false })
      .then(({ data: m }) => setMine((m ?? []) as HubGame[]))
  }, [me])
  useEffect(load, [load])

  const list = useMemo(
    () =>
      (games ?? []).filter(
        (g) =>
          (!communityId || g.circle_id === communityId) &&
          (platform === 'all' || g.platforms.includes(platform as never)) &&
          (!q.trim() || `${g.title} ${g.tagline} ${g.tags.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())),
      ),
    [games, platform, q, communityId],
  )

  return (
    <div className="page-wide pb-8">
      <PageHeader title={t('Games')} subtitle={t('Made by people in Haatmilao. Play in your browser or download.')} action={
        <Link to="/games/new" className="btn-primary"><Plus size={18} aria-hidden /> {t('Add')}</Link>
      } />
      <div className="space-y-4 px-4 md:px-6">
        {mine.length > 0 && (
          <section className="space-y-2 lg:hidden">
            <p className="text-sm font-medium text-ink-700">{t('Your games')}</p>
            {mine.map((g) => (
              <Link key={g.id} to={`/games/g/${g.id}`} className="flex items-center justify-between rounded-[12px] bg-ink-100/60 px-3 py-2 text-sm">
                <span className="truncate">{g.title}</span>
                <span className="shrink-0 text-xs text-ink-500">
                  {t(STATUS_LABEL[g.status])}
                </span>
              </Link>
            ))}
          </section>
        )}

        <input
          className="w-full rounded-[12px] border border-ink-900/15 bg-surface/70 px-3 py-2.5 text-[15px] text-ink-950 placeholder:text-ink-500"
          placeholder={t('Search games')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[{ id: 'all', label: 'All' }, ...PLATFORMS].map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={platform === p.id}
              onClick={() => setPlatform(p.id)}
              className={`shrink-0 rounded-[10px] px-3 py-1.5 text-sm ${platform === p.id ? 'bg-ink-900 text-paper' : 'bg-ink-100/70 text-ink-700'}`}
            >
              {t(p.label)}
            </button>
          ))}
        </div>

        {error && <LoadFailed error={error} again={load} />}
      {games === null ? (
          <Spinner shape="card" />
        ) : list.length === 0 ? (
          <EmptyState title={games.length ? t('No games match') : t('No games yet')}>
            {games.length ? t('Try another platform or search.') : t('Be the first: upload a game you made.')}
            <ShowAll />
          </EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {list.map((g) => (
              <GameCard key={g.id} g={g} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
