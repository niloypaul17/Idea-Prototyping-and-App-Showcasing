import { NeedCommunity } from '../components/NeedCommunity'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { LocateFixed, Plus } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { useOpenPosts } from '../hooks/usePosts'
import { useLocation } from '../hooks/useLocation'
import { DEFAULT_CENTER, distanceM } from '../lib/geo'
import { MapView } from '../components/MapView'
import { PostCard } from '../components/PostCard'
import { EmptyState, LoadFailed, PageHeader, Spinner } from '../components/ui'
import type { LatLng } from '../types'
import { t } from '../lib/i18n'

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'ask', label: 'Asks' },
  { key: 'offer', label: 'Offers' },
  { key: 'urgent', label: 'Urgent' },
] as const

// "Help" (/nearby): ask for help, and the live map of open requests in my circle, nearest first.
// The streak and the other parts of the app are on the Home dashboard (Dashboard.tsx).
export default function Home() {
  const { circle, session } = useSession()
  const { posts, loading, error, reload } = useOpenPosts(circle?.id)
  const { position } = useLocation(true)
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('all')
  const [center, setCenter] = useState<LatLng | null>(null)

  const circleCenter = useMemo(
    () =>
      circle?.center_lat != null && circle.center_lng != null
        ? { lat: circle.center_lat, lng: circle.center_lng }
        : DEFAULT_CENTER,
    [circle?.center_lat, circle?.center_lng],
  )
  const mapCenter = center ?? circleCenter
  const me = session?.user.id

  const shown = useMemo(() => {
    const list = posts.filter((p) => {
      if (filter === 'urgent') return p.urgency === 'high'
      if (filter === 'ask' || filter === 'offer') return p.type === filter
      return true
    })
    const from = position ?? circleCenter
    return list
      .map((p) => ({
        post: p,
        distance: distanceM(from, { lat: p.approx_lat, lng: p.approx_lng }),
      }))
      .sort(
        (a, b) =>
          Number(b.post.urgency === 'high') - Number(a.post.urgency === 'high') ||
          a.distance - b.distance,
      )
  }, [posts, filter, position, circleCenter])

  return (
    // Laptop (lg): fills the window; list on the left, map on the right. Phone: map on top, list below.
    <div className="lg:flex lg:h-[calc(100dvh-52px)] lg:flex-col">
      {/* asking and helping live together on this screen */}
      <PageHeader
        title={t('Help')}
        subtitle={`${circle?.name ?? ''} · ${t('{n} open', { n: posts.length })}`}
        action={
          <Link to="/new" className="btn-primary">
            <Plus size={18} strokeWidth={2} aria-hidden /> {t('Ask')}
          </Link>
        }
      />

      <NeedCommunity className="px-4 pb-2 md:px-6" />
      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[460px_minmax(0,1fr)]">
        <div className="relative px-4 pt-1 md:px-6 lg:order-2 lg:h-full lg:pb-6 lg:pl-0 lg:pt-0">
          <MapView
            center={mapCenter}
            zoom={16}
            posts={shown.map((s) => s.post)}
            me={position}
            className="h-[26dvh] min-h-44 rounded-2xl md:h-[32dvh] lg:h-full"
          />
          {position && (
            <button
              onClick={() => setCenter({ ...position })}
              className="absolute bottom-3 right-7 z-[500] md:right-9 lg:bottom-9 lg:right-3 flex size-11 items-center justify-center rounded-xl glass text-ink-700 hover:bg-surface/80"
              aria-label={t('Centre on me')}
            >
              <LocateFixed size={18} strokeWidth={1.5} />
            </button>
          )}
        </div>

        <div className="lg:order-1 lg:overflow-y-auto lg:pb-6">
          <div
            className="grid grid-cols-4 gap-1 px-4 pt-4 md:px-6 lg:pt-0"
            role="tablist"
            aria-label={t('Filter')}
          >
            {FILTERS.map((f) => (
              <button
                key={f.key}
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={`h-11 rounded-xl text-sm font-medium transition-colors ${
                  filter === f.key ? 'bg-ink-900 text-paper' : 'text-ink-700 hover:bg-ink-100'
                }`}
              >
                {t(f.label)}
              </button>
            ))}
          </div>

          <section className="space-y-2 px-4 pt-4 md:px-6" aria-label={t('Open requests')}>
            {error && <LoadFailed error={error} again={reload} />}
            {loading ? (
              <Spinner label={t('Loading requests')} />
            ) : shown.length === 0 ? !error && (
              <EmptyState title={t('Nothing open here right now')}>
                {t('Ask for something, or set')}{' '}
                <Link to="/route" className="font-medium text-accent-strong">
                  {t('your way')}
                </Link>{' '}
                {t('to see requests along your route.')}
              </EmptyState>
            ) : (
              shown.map(({ post, distance }) => (
                <PostCard
                  key={post.id}
                  post={post}
                  distance={post.author_id === me ? undefined : distance}
                />
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
