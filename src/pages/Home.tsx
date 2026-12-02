import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { LocateFixed } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { useOpenPosts } from '../hooks/usePosts'
import { useLocation } from '../hooks/useLocation'
import { DEFAULT_CENTER, distanceM } from '../lib/geo'
import { MapView } from '../components/MapView'
import { PostCard } from '../components/PostCard'
import { EmptyState, Notice, Spinner } from '../components/ui'
import type { LatLng } from '../types'

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'ask', label: 'Asks' },
  { key: 'offer', label: 'Offers' },
  { key: 'urgent', label: 'Urgent' },
] as const

// "Nearby": the live map of open requests in my circle, nearest first.
export default function Home() {
  const { circle, circles, setCircleId, session } = useSession()
  const { posts, loading, error } = useOpenPosts(circle?.id)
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
      .map((p) => ({ post: p, distance: distanceM(from, { lat: p.approx_lat, lng: p.approx_lng }) }))
      .sort((a, b) => Number(b.post.urgency === 'high') - Number(a.post.urgency === 'high') || a.distance - b.distance)
  }, [posts, filter, position, circleCenter])

  return (
    <div>
      <header className="flex items-center justify-between gap-3 px-4 pb-3 pt-5">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-7 tracking-tight text-ink-950">Nearby</h1>
          {circles.length > 1 ? (
            <select
              className="-ml-1 mt-0.5 max-w-full truncate rounded-md bg-transparent px-1 text-sm text-ink-500"
              value={circle?.id}
              onChange={(e) => setCircleId(e.target.value)}
              aria-label="Circle"
            >
              {circles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="mt-0.5 truncate text-sm text-ink-500">{circle?.name}</p>
          )}
        </div>
        <span className="font-mono text-xs tabular-nums text-ink-500">{posts.length} open</span>
      </header>

      <div className="relative">
        <MapView center={mapCenter} zoom={16} posts={shown.map((s) => s.post)} me={position} className="h-[38dvh] min-h-56" />
        {position && (
          <button
            onClick={() => setCenter({ ...position })}
            className="hairline absolute bottom-3 right-3 z-[500] flex size-11 items-center justify-center rounded-[10px] bg-white text-ink-700 hover:bg-ink-100"
            aria-label="Centre on me"
          >
            <LocateFixed size={18} strokeWidth={1.5} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-4 gap-1 px-4 pt-4" role="tablist" aria-label="Filter">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`h-9 rounded-[10px] text-[13px] font-medium transition-colors ${
              filter === f.key ? 'bg-ink-900 text-white' : 'text-ink-700 hover:bg-ink-100'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <section className="space-y-2 px-4 pt-3" aria-label="Open requests">
        {error && <Notice>{error}</Notice>}
        {loading ? (
          <Spinner label="Loading requests" />
        ) : shown.length === 0 ? (
          <EmptyState title="Nothing open here right now">
            Ask for something, or set <Link to="/route" className="font-medium text-accent-strong">your way</Link> to
            see requests along your route.
          </EmptyState>
        ) : (
          shown.map(({ post, distance }) => (
            <PostCard key={post.id} post={post} distance={post.author_id === me ? undefined : distance} />
          ))
        )}
      </section>
    </div>
  )
}
